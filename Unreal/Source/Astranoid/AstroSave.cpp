#include "AstroSession.h"
#include "AstroHost.h"
#include "AstroStory.h"

#include "Dom/JsonObject.h"
#include "HAL/CriticalSection.h"
#include "HAL/FileManager.h"
#include "Misc/Crc.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

namespace AstroSave
{
using FJson = TSharedPtr<FJsonObject>;
using FValues = TArray<TSharedPtr<FJsonValue>>;
using FWriter = TJsonWriter<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>;
constexpr int32 MaxBytes = 512 * 1024;

FString SlotPath(int32 Slot)
{
    return (AstroHost::Web() ? AstroHost::Profile() : FPaths::ProjectSavedDir()) / TEXT("SaveGames") /
        (Slot == 0 ? TEXT("Astranoid0.sav") : TEXT("Astranoid1.sav"));
}

void WriteParts(FWriter& Writer, const TCHAR* Name, const TArray<FAstroPart>& Parts)
{
    Writer.WriteArrayStart(Name);
    for (const auto& P : Parts)
    {
        Writer.WriteObjectStart();
        Writer.WriteValue(TEXT("kind"), P.Kind);
        Writer.WriteValue(TEXT("x"), P.X);
        Writer.WriteValue(TEXT("z"), P.Z);
        Writer.WriteValue(TEXT("turn"), P.Turn);
        Writer.WriteValue(TEXT("on"), P.bOn);
        Writer.WriteObjectEnd();
    }
    Writer.WriteArrayEnd();
}

bool Encode(const FAstroSession& S, FString& Body)
{
    auto Writer = TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Body);
    Writer->WriteObjectStart();
    Writer->WriteValue(TEXT("sequence"), S.SaveSequence + 1);
    Writer->WriteValue(TEXT("zone"), S.Zone);
    Writer->WriteValue(TEXT("x"), S.Position.X);
    Writer->WriteValue(TEXT("z"), S.Position.Y);
    Writer->WriteValue(TEXT("seconds"), S.Seconds);
    Writer->WriteValue(TEXT("plot"), S.Plot);
    Writer->WriteValue(TEXT("energy"), S.Energy);
    Writer->WriteValue(TEXT("night"), S.bNight);
    Writer->WriteValue(TEXT("reduced"), S.bReducedMotion);
    Writer->WriteValue(TEXT("toggleSprint"), S.bToggleSprint);
    Writer->WriteArrayStart(TEXT("flags"));
    for (const auto& Flag : S.Flags) Writer->WriteValue(Flag);
    Writer->WriteArrayEnd();
    Writer->WriteObjectStart(TEXT("counts"));
    for (const auto& Pair : S.Counts) Writer->WriteValue(Pair.Key, Pair.Value);
    Writer->WriteObjectEnd();
    WriteParts(*Writer, TEXT("buildings"), S.Buildings);
    WriteParts(*Writer, TEXT("pieces"), S.Pieces);
    Writer->WriteObjectEnd();
    return Writer->Close();
}

bool ReadParts(const FJsonObject& Data, TArray<FAstroPart>& Out, bool bBuilding, bool bWeb)
{
    const FValues* Values = nullptr;
    if (!Data.TryGetArrayField(bBuilding ? TEXT("buildings") : TEXT("pieces"), Values) ||
        Values->Num() > (bBuilding ? 9 : 200)) return false;
    Out.Reserve(Values->Num());
    for (const auto& Value : *Values)
    {
        const FJson* Part = nullptr;
        FAstroPart P;
        if (!Value->TryGetObject(Part) || !Part->IsValid() ||
            !(*Part)->TryGetStringField(TEXT("kind"), P.Kind) || P.Kind.IsEmpty() || P.Kind.Len() > 32 ||
            !(*Part)->TryGetNumberField(bBuilding && bWeb ? TEXT("col") : TEXT("x"), P.X) ||
            !(*Part)->TryGetNumberField(bBuilding && bWeb ? TEXT("row") : TEXT("z"), P.Z) ||
            !(*Part)->TryGetNumberField(TEXT("turn"), P.Turn) ||
            (bBuilding && !(*Part)->TryGetBoolField(TEXT("on"), P.bOn))) return false;
        if (P.X < 0 || P.X >= (bBuilding ? 6 : 10) || P.Z < 0 || P.Z >= (bBuilding ? 5 : 10) ||
            P.Turn < 0 || P.Turn > 3) return false;
        Out.Add(MoveTemp(P));
    }
    return true;
}

bool ReadCommon(const FJsonObject& Data, FAstroSession& S, bool bWeb)
{
    const FValues* Flags = nullptr;
    if (!Data.TryGetStringField(TEXT("zone"), S.Zone) ||
        (S.Zone != TEXT("H") && S.Zone != TEXT("S") && S.Zone != TEXT("R") && S.Zone != TEXT("O")) ||
        !Data.TryGetNumberField(TEXT("x"), S.Position.X) ||
        !Data.TryGetNumberField(bWeb ? TEXT("y") : TEXT("z"), S.Position.Y) ||
        !Data.TryGetNumberField(TEXT("seconds"), S.Seconds) || !FMath::IsFinite(S.Seconds) ||
        S.Seconds < 0 || S.Seconds > 1.e10 || !FMath::IsFinite(S.Position.X) || !FMath::IsFinite(S.Position.Y) ||
        !Data.TryGetArrayField(TEXT("flags"), Flags) || Flags->Num() > 2048) return false;
    for (const auto& Value : *Flags)
    {
        FString Key;
        if (!Value->TryGetString(Key) || Key.Len() > 128) return false;
        S.Flags.Add(MoveTemp(Key));
    }
    return true;
}

bool Decode(const FJsonObject& Data, FAstroSession& S)
{
    const FJson* Counts = nullptr;
    if (!ReadCommon(Data, S, false) || !Data.TryGetNumberField(TEXT("sequence"), S.SaveSequence) ||
        S.SaveSequence < 1 || !Data.TryGetNumberField(TEXT("energy"), S.Energy) || !FMath::IsFinite(S.Energy) ||
        S.Energy < 0 || S.Energy > 100 || !Data.TryGetBoolField(TEXT("night"), S.bNight) ||
        !Data.TryGetBoolField(TEXT("reduced"), S.bReducedMotion) ||
        !Data.TryGetBoolField(TEXT("toggleSprint"), S.bToggleSprint) ||
        !Data.TryGetStringField(TEXT("plot"), S.Plot) ||
        (!S.Plot.IsEmpty() && S.Plot != TEXT("grove") && S.Plot != TEXT("orbit")) ||
        !Data.TryGetObjectField(TEXT("counts"), Counts) || (*Counts)->Values.Num() > 256 ||
        !ReadParts(Data, S.Buildings, true, false) || !ReadParts(Data, S.Pieces, false, false)) return false;
    for (const auto& Entry : (*Counts)->Values)
    {
        int32 Count;
        if (Entry.Key.Len() > 128 || !Entry.Value->TryGetNumber(Count) || Count < 0) return false;
        S.Counts.Add(Entry.Key, Count);
    }
    return true;
}

// Web snapshots are validated and migrated by src/save.ts before export.
// Keep completed bundles separate from a partially filled current crate.
bool ReadCaches(const FJsonObject& Caches, FAstroSession& S)
{
    struct FCache { const TCHAR* Id; FIntVector Payload; };
    const FCache Regions[] = { { TEXT("S"), {3,1,3} }, { TEXT("R"), {5,2,1} }, { TEXT("O"), {2,3,2} } };
    for (const FCache& Region : Regions)
    {
        const FJson* Cache = nullptr;
        const FValues* Remaining = nullptr;
        bool bFound;
        int32 Bundles;
        double Wait;
        if (!Caches.TryGetObjectField(Region.Id, Cache) ||
            !(*Cache)->TryGetBoolField(TEXT("found"), bFound) ||
            !(*Cache)->TryGetNumberField(TEXT("count"), Bundles) || Bundles < 0 || Bundles > 60 ||
            !(*Cache)->TryGetNumberField(TEXT("wait"), Wait) || Wait < 0 || Wait > 240 ||
            !(*Cache)->TryGetArrayField(TEXT("remaining"), Remaining) || Remaining->Num() != 3) return false;
        if (bFound) S.Mark(FString(TEXT("found-")) + Region.Id);
        S.Set(FString(TEXT("bundles-")) + Region.Id, Bundles);
        S.Set(FString(TEXT("wait-")) + Region.Id, FMath::CeilToInt(Wait));
        for (int32 I = 0; I < 3; ++I)
        {
            int32 Left;
            if (!(*Remaining)[I]->TryGetNumber(Left) || Left < 0 || Left > Region.Payload[I]) return false;
            if (!Wait) S.Set(FString::Printf(TEXT("taken-%s-%d"), Region.Id, I), Region.Payload[I] - Left);
        }
    }
    return true;
}

bool ReadCrew(const FJsonObject& Base, FAstroSession& S)
{
    const FJson* Crew = nullptr;
    const FJson* Cooldowns = nullptr;
    FString Member;
    double Swap;
    if (!Base.TryGetObjectField(TEXT("crew"), Crew) || !Base.TryGetObjectField(TEXT("cooldowns"), Cooldowns) ||
        !Base.TryGetStringField(TEXT("member"), Member) ||
        !Base.TryGetNumberField(TEXT("swapWait"), Swap) || Swap < 0 || Swap > 0.5) return false;
    S.Set(TEXT("swapWait"), FMath::CeilToInt(Swap * 10));
    const TCHAR* Names[] = {TEXT("astra"), TEXT("danbi"), TEXT("daon")};
    if (Member != Names[0] && Member != Names[1] && Member != Names[2]) return false;
    for (int32 I = 0; I < 3; ++I)
    {
        const TCHAR* Name = Names[I];
        if (Member == Name) S.Set(TEXT("member"), I);
        double Wait;
        if (!(*Cooldowns)->TryGetNumberField(Name, Wait) || Wait < 0 || Wait > 12) return false;
        S.Set(FString::Printf(TEXT("cooldown-%d"), I), FMath::CeilToInt(Wait * 10));
        if (I == 0) continue;
        const FJson* Person = nullptr;
        int32 Tasks;
        if (!(*Crew)->TryGetObjectField(Name, Person) || !(*Person)->TryGetNumberField(TEXT("tasks"), Tasks) ||
            Tasks < 0 || Tasks > (I == 1 ? 3 : 7)) return false;
        S.Set(FString(TEXT("tasks-")) + Name, Tasks);
        for (int32 Task = 0; Task <= I; ++Task)
            if (Tasks & (1 << Task))
                S.Mark(FString(I == 1 ? TEXT("D-") : TEXT("W-")) + FString::FromInt(Task+1));
        for (const TCHAR* Key : {TEXT("invited"), TEXT("joined"), TEXT("tuned")})
        {
            bool bValue;
            if (!(*Person)->TryGetBoolField(Key, bValue)) return false;
            if (bValue) S.Mark(FString(Key) + TEXT("-") + Name);
        }
    }
    return true;
}

bool ReadFrontier(const FJsonObject& Frontier, FAstroSession& S)
{
    FString Cargo, Method;
    bool bCalibrated;
    int32 Stage, Events;
    if (!Frontier.TryGetBoolField(TEXT("upgraded"), bCalibrated) ||
        !Frontier.TryGetNumberField(TEXT("stage"), Stage) || Stage < 0 || Stage > 3 ||
        !Frontier.TryGetNumberField(TEXT("events"), Events) || Events < 0 || Events > 15 ||
        !Frontier.TryGetStringField(TEXT("cargo"), Cargo) || !Frontier.TryGetStringField(TEXT("resolved"), Method)) return false;
    const TCHAR* Methods[] = {TEXT("none"), TEXT("tool"), TEXT("combo"), TEXT("manual")};
    const TCHAR* Routes[] = {TEXT("none"), TEXT("R"), TEXT("O"), TEXT("S")};
    if (bCalibrated) S.Mark(TEXT("calibrated"));
    S.Set(TEXT("stage"), Stage);
    S.Set(TEXT("events"), Events);
    for (int32 I = 1; I < 4; ++I)
    {
        if (Cargo == Routes[I]) S.Set(TEXT("cargo"), I);
        if (Method == Methods[I]) S.Set(TEXT("resolved"), I);
    }
    return (Cargo == Routes[0] || S.Count(TEXT("cargo")) == Stage+1) &&
        (Method == Methods[0] || S.Count(TEXT("resolved")));
}

bool Import(const FString& Path, FAstroSession& S)
{
    FString Text;
    FJson Data;
    const FJson* Base = nullptr;
    int32 Schema;
    if (IFileManager::Get().FileSize(*Path) > MaxBytes || !FFileHelper::LoadFileToString(Text, *Path) ||
        !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Data) || !Data.IsValid() ||
        !Data->TryGetNumberField(TEXT("schema"), Schema) || Schema != 5 ||
        !ReadCommon(*Data, S, true) || !Data->TryGetObjectField(TEXT("base"), Base)) return false;
    if (!S.Has(TEXT("terrain-v2")))
    {
        if (S.Zone == TEXT("S")) S.Position = FVector2D(-77,8);
        else if (S.Zone == TEXT("R")) S.Position = FVector2D(76,11);
        else if (S.Zone == TEXT("O")) S.Position = FVector2D(0,-78);
        else S.Position = FVector2D(0,92);
        S.Mark(TEXT("terrain-v2"));
    }
    else
    {
        S.Position.X = FMath::Clamp(S.Position.X - 200., -149., 149.);
        S.Position.Y = FMath::Clamp(S.Position.Y - 200., -149., 149.);
    }
    for (const TCHAR* Key : {TEXT("accepted"), TEXT("deck"), TEXT("supply"), TEXT("blueprint"), TEXT("b01"),
        TEXT("pinned"), TEXT("record"), TEXT("b02"), TEXT("decoded"), TEXT("b03"), TEXT("b04"), TEXT("combo")})
    {
        bool bValue;
        if (!(*Base)->TryGetBoolField(Key, bValue)) return false;
        if (bValue) S.Mark(Key);
    }
    for (const TCHAR* Key : {TEXT("upgraded"), TEXT("meal")})
    {
        bool bValue;
        if (!(*Base)->TryGetBoolField(Key, bValue)) return false;
        S.Set(Key, bValue ? 1 : 0);
    }
    int32 Grants;
    double Growth;
    const FJson* Caches = nullptr;
    const FJson* Frontier = nullptr;
    if (!(*Base)->TryGetNumberField(TEXT("grants"), Grants) || Grants < 0 || Grants > 63 ||
        !(*Base)->TryGetNumberField(TEXT("growth"), Growth) || Growth < 0 || Growth > 240 ||
        !(*Base)->TryGetObjectField(TEXT("caches"), Caches) || !ReadCaches(**Caches, S) ||
        !(*Base)->TryGetObjectField(TEXT("frontier"), Frontier) || !ReadFrontier(**Frontier, S) ||
        !ReadCrew(**Base, S) || !ReadParts(**Base, S.Buildings, true, true)) return false;
    S.Set(TEXT("grants"), Grants);
    S.Set(TEXT("growth"), FMath::FloorToInt(Growth));
    if (Data->HasField(TEXT("plot")))
    {
        const FJson* Plot = nullptr;
        if (!Data->TryGetObjectField(TEXT("plot"), Plot) || !(*Plot)->TryGetStringField(TEXT("theme"), S.Plot) ||
            (S.Plot != TEXT("grove") && S.Plot != TEXT("orbit")) ||
            !ReadParts(**Plot, S.Pieces, false, true)) return false;
    }
    AstroStory::Import(S);
    return true;
}

enum class EStatus { Missing, Valid, Damaged, Incompatible, Unreadable };

FString Header(const FString& Body)
{
    // Cover the sequence as well as the payload. A torn generation number
    // must never cause an older snapshot to win the slot election.
    return FString::Printf(TEXT("Astranoid/1/%08x\n"), FCrc::StrCrc32(*Body));
}

struct FSlot
{
    EStatus Status = EStatus::Missing;
    int32 Sequence = 0;
    FJson Data;

    EStatus Read(const FString& Path)
    {
        IFileManager& Files = IFileManager::Get();
        if (!Files.FileExists(*Path)) return EStatus::Missing;
        const int64 Size = Files.FileSize(*Path);
        if (Size < 0 || Size > MaxBytes) return EStatus::Unreadable;
        FString Text;
        if (!FFileHelper::LoadFileToString(Text, *Path)) return EStatus::Unreadable;
        if (Text.StartsWith(TEXT("Astranoid/")) && !Text.StartsWith(TEXT("Astranoid/1/"))) return EStatus::Incompatible;
        int32 Line;
        if (!Text.FindChar('\n', Line) || Line > 64) return EStatus::Damaged;
        const FString Expected = Text.Left(Line + 1);
        Text.RightChopInline(Line + 1, EAllowShrinking::No);
        if (Expected != Header(Text) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Data) ||
            !Data.IsValid() || !Data->TryGetNumberField(TEXT("sequence"), Sequence) || Sequence < 1)
            return EStatus::Damaged;
        return EStatus::Valid;
    }
};

struct FPair
{
    FSlot Slots[2];
    int32 Latest = 0;
    bool bProtected = false;
    bool bDamaged = false;

    explicit FPair(bool bLoading)
    {
        for (int32 I = 0; I < 2; ++I)
        {
            FSlot& Slot = Slots[I];
            Slot.Status = Slot.Read(SlotPath(I));
            // Saving needs only the sequence and integrity check. Release each
            // JSON tree before examining the next slot or encoding a new one.
            if (!bLoading) Slot.Data.Reset();
            if (Slot.Status == EStatus::Valid && (Slot.Sequence & 1) != I) Slot.Status = EStatus::Damaged;
            if (Slot.Status != EStatus::Valid) Slot.Sequence = 0;
            bProtected |= Slot.Status == EStatus::Incompatible || Slot.Status == EStatus::Unreadable;
            bDamaged |= Slot.Status == EStatus::Damaged;
            Latest = FMath::Max(Latest, Slot.Sequence);
        }
    }
};

// Don't replace world data, callbacks, UI or render state when applying a save.
void Apply(FAstroSession& S, FAstroSession&& Candidate)
{
    S.SaveSequence = Candidate.SaveSequence;
    S.Zone = MoveTemp(Candidate.Zone);
    S.Position = Candidate.Position;
    S.Seconds = Candidate.Seconds;
    S.Energy = Candidate.Energy;
    S.Plot = MoveTemp(Candidate.Plot);
    S.bNight = Candidate.bNight;
    S.bReducedMotion = Candidate.bReducedMotion;
    S.bToggleSprint = Candidate.bToggleSprint;
    S.Flags = MoveTemp(Candidate.Flags);
    S.Counts = MoveTemp(Candidate.Counts);
    S.Buildings = MoveTemp(Candidate.Buildings);
    S.Pieces = MoveTemp(Candidate.Pieces);
    ++S.Revision;
}
}

void FAstroSession::Load()
{
    using namespace AstroSave;
    const FPair Pair(true);
    bSaveBlocked = Pair.bProtected;
    if (Pair.Latest > 0)
    {
        for (int32 Attempt = 0; Attempt < 2; ++Attempt)
        {
            const FSlot& Slot = Pair.Slots[(Pair.Latest & 1) ^ Attempt];
            if (Slot.Status != EStatus::Valid) continue;
            FAstroSession Candidate;
            if (!Decode(*Slot.Data, Candidate)) continue;
            Apply(*this, MoveTemp(Candidate));
            if (Attempt) bSaveBlocked = true;
            if (bSaveBlocked) Notify(TEXT("읽을 수 없는 저장 파일이 있습니다. 임시 플레이로 진행합니다."));
            else if (Pair.bDamaged) Notify(TEXT("직전 정상 기록에서 복구했습니다."));
            return;
        }
    }
    if (Pair.Latest || Pair.bProtected || Pair.bDamaged)
    {
        bSaveBlocked = true;
        Notify(TEXT("저장 기록의 판본 또는 파일을 확인하세요. 임시 플레이로 진행합니다."));
        return;
    }

    const FString ImportPath = FPaths::ProjectSavedDir() / TEXT("Import.json");
    if (AstroHost::Web() || !IFileManager::Get().FileExists(*ImportPath))
    {
        Mark(TEXT("visit-H"));
        Mark(TEXT("terrain-v2"));
        return;
    }
    FAstroSession Candidate;
    if (!Import(ImportPath, Candidate))
    {
        bSaveBlocked = true;
        Notify(TEXT("웹 저장 기록을 읽지 못했습니다. 임시 플레이로 진행합니다."));
        return;
    }
    Apply(*this, MoveTemp(Candidate));
    if (Save()) Notify(TEXT("웹 탐사 기록을 가져왔습니다."));
}

bool FAstroSession::Save()
{
    using namespace AstroSave;
    if (bSaveBlocked || SaveSequence == MAX_int32)
    {
        Notify(TEXT("임시 플레이 · 진행 기록을 저장할 수 없습니다."));
        return false;
    }

    // Pixel Streaming and local testing can start independent processes.
    // Serialise the revision check and file replacement across both.
    FSystemWideCriticalSection Lock(TEXT("AstranoidSaveGames"), FTimespan::FromMilliseconds(50));
    if (!Lock.IsValid())
    {
        Notify(TEXT("저장 장치가 사용 중입니다. 잠시 후 다시 시도하세요."));
        return false;
    }
    const FPair Pair(false);
    if (Pair.bProtected || Pair.Latest != SaveSequence || (!SaveSequence && Pair.bDamaged))
    {
        bSaveBlocked = true;
        Notify(TEXT("저장 기록이 변경되었거나 읽을 수 없습니다. 다시 실행하세요."));
        return false;
    }

    const int32 Target = (SaveSequence + 1) & 1;
    const FString SavePath = SlotPath(Target);
    const FString Temp = SavePath + TEXT(".tmp");
    FString Payload;
    IFileManager& Files = IFileManager::Get();
    if (!Encode(*this, Payload) || Payload.Len() > (MaxBytes - 64) / 3 ||
        !Files.MakeDirectory(*FPaths::GetPath(SavePath), true) ||
        !FFileHelper::SaveStringToFile(Header(Payload) + Payload, *Temp, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
    {
        Files.Delete(*Temp);
        Notify(TEXT("저장하지 못했습니다. 디스크 공간과 권한을 확인하세요."));
        return false;
    }

    // Only replace the inactive slot. Retain damaged bytes separately so
    // recovery never overwrites the user's sole surviving copy.
    if (Pair.Slots[Target].Status == EStatus::Damaged)
    {
        const FString Retained = SavePath + TEXT(".damaged.") + FGuid::NewGuid().ToString();
        if (!Files.Move(*Retained, *SavePath, false))
        {
            Files.Delete(*Temp);
            Notify(TEXT("손상된 저장 기록을 보존할 수 없습니다."));
            return false;
        }
    }
    if (!Files.Move(*SavePath, *Temp, true))
    {
        Files.Delete(*Temp);
        Notify(TEXT("저장 파일을 교체하지 못했습니다. 잠시 후 다시 시도하세요."));
        return false;
    }
    ++SaveSequence;
    return true;
}
