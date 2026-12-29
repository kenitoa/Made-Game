#include "AstroBase.h"
#include "AstroDrone.h"
#include "AstroSession.h"

namespace AstroBase
{
namespace
{
using FChoices = TArray<FAstroChoice>;

// Keep indices aligned with the browser save: alloys, circuits, fibre.
struct FModuleDef
{
    const TCHAR* Kind;
    const TCHAR* Label;
    int32 Size;
    FIntVector Cost;
    int32 Power;
};

const FModuleDef Modules[] = {
    { TEXT("solar"), TEXT("집광기"), 2, {4,2,0}, 6 },
    { TEXT("bench"), TEXT("공작대"), 2, {4,2,2}, -3 },
    { TEXT("tower"), TEXT("측량탑"), 1, {2,2,1}, -2 },
    { TEXT("garden"), TEXT("재배실"), 2, {3,1,3}, -2 },
    { TEXT("cabin"), TEXT("승무원실"), 2, {4,2,3}, -3 },
    { TEXT("launch"), TEXT("활공 사출대"), 2, {4,3,2}, -4 },
    { TEXT("lamp1"), TEXT("표지등 1"), 1, {1,0,1}, 0 },
    { TEXT("lamp2"), TEXT("표지등 2"), 1, {1,0,1}, 0 },
    { TEXT("lamp3"), TEXT("표지등 3"), 1, {1,0,1}, 0 }
};

struct FDepot
{
    const TCHAR* Id;
    const TCHAR* Label;
    const TCHAR* Found;
    const TCHAR* Bundles;
    const TCHAR* Wait;
    const TCHAR* Taken[3];
    FIntVector Payload;
};

const FDepot Depots[] = {
    { TEXT("B-rail"), TEXT("레일 회수함"), TEXT("found-R"), TEXT("bundles-R"), TEXT("wait-R"),
        { TEXT("taken-R-0"), TEXT("taken-R-1"), TEXT("taken-R-2") }, {5,2,1} },
    { TEXT("B-wave"), TEXT("안테나 회수함"), TEXT("found-O"), TEXT("bundles-O"), TEXT("wait-O"),
        { TEXT("taken-O-0"), TEXT("taken-O-1"), TEXT("taken-O-2") }, {2,3,2} },
    { TEXT("B-cache"), TEXT("능선 회수함"), TEXT("found-S"), TEXT("bundles-S"), TEXT("wait-S"),
        { TEXT("taken-S-0"), TEXT("taken-S-1"), TEXT("taken-S-2") }, {3,1,3} }
};

const FIntVector Upgrade(3,2,1);
const FIntVector Rewards[] = { {2,1,1}, {2,1,2}, {3,2,0}, {1,2,2}, {2,0,3}, {1,2,1} };
const TCHAR* Members[] = { TEXT("아스트라"), TEXT("단비"), TEXT("다온") };
const TCHAR* Joined[] = { TEXT("joined-danbi"), TEXT("joined-daon") };
const TCHAR* Invited[] = { TEXT("invited-danbi"), TEXT("invited-daon") };
const TCHAR* Tuned[] = { TEXT("tuned-danbi"), TEXT("tuned-daon") };
const TCHAR* Tasks[] = { TEXT("tasks-danbi"), TEXT("tasks-daon") };
const TCHAR* Cooldowns[] = { TEXT("cooldown-0"), TEXT("cooldown-1"), TEXT("cooldown-2") };
const TCHAR* Cargo[] = { TEXT("강철 지지대"), TEXT("유도 송신기"), TEXT("압축 송풍기") };
const TCHAR* CargoSites[] = { TEXT("P2-yard"), TEXT("B-wave"), TEXT("B-cache") };
const TCHAR* Stages[] = { TEXT("측량 부지"), TEXT("고지 데크"), TEXT("물류 창고"), TEXT("고지 발진 기지") };

int32 Bits(int32 Mask)
{
    return FMath::CountBits(static_cast<uint64>(Mask));
}

const FModuleDef* Lookup(const FString& Kind)
{
    for (const FModuleDef& Def : Modules)
        if (Kind == Def.Kind) return &Def;
    return nullptr;
}

int32 FindModule(const FAstroSession& S, int32 Index)
{
    return S.Buildings.IndexOfByPredicate([Index](const FAstroPart& P){ return P.Kind == Modules[Index].Kind; });
}

FString Materials(const FIntVector& V)
{
    return FString::Printf(TEXT("합금재 %d · 회로 %d · 섬유 %d"), V.X, V.Y, V.Z);
}

bool CanPay(const FIntVector& Stock, const FIntVector& Cost)
{
    return Stock.X >= Cost.X && Stock.Y >= Cost.Y && Stock.Z >= Cost.Z;
}

// The warehouse cap includes installed parts. A grant over cap stays in
// reserve, so removing a module or earning another grant never loses stock.
FIntVector Owned(const FAstroSession& S)
{
    FIntVector Total = S.Has(TEXT("accepted")) ? FIntVector(8,4,2) : FIntVector::ZeroValue;
    if (S.Has(TEXT("supply"))) Total += FIntVector(2,2,1);
    for (const FDepot& D : Depots)
    {
        Total += D.Payload * S.Count(D.Bundles);
        for (int32 I = 0; I < 3; ++I) Total[I] += S.Count(D.Taken[I]);
    }
    const int32 Grants = S.Count(TEXT("grants"));
    for (int32 I = 0; I < UE_ARRAY_COUNT(Rewards); ++I)
        if (Grants & (1 << I)) Total += Rewards[I];
    for (int32 I = 0; I < 3; ++I) Total[I] = FMath::Min(60, Total[I]);
    return Total;
}

FIntVector Stock(const FAstroSession& S)
{
    FIntVector Total = Owned(S);
    for (const FAstroPart& P : S.Buildings)
        if (const FModuleDef* Def = Lookup(P.Kind)) Total -= Def->Cost;
    if (S.Count(TEXT("upgraded"))) Total -= Upgrade;
    return Total;
}

int32 FreePower(const FAstroSession& S)
{
    int32 Free = 0;
    for (const FAstroPart& P : S.Buildings)
    {
        if (!P.bOn) continue;
        if (const FModuleDef* Def = Lookup(P.Kind))
            Free += Def->Power + (Def->Power > 0 && S.Count(TEXT("upgraded")) ? 4 : 0);
    }
    return Free;
}

void Commit(FAstroSession& S, const FString& Message)
{
    // Array edits (move, rotate, power or demolish) have no matching flag.
    ++S.Revision;
    const bool bRestored = !S.Has(TEXT("b01")) && S.Has(TEXT("supply")) &&
        Active(S, TEXT("solar")) && Active(S, TEXT("bench")) && Active(S, TEXT("tower"));
    if (bRestored) S.Mark(TEXT("b01"));
    S.Notify(bRestored ? TEXT("B01 완료 · 작업장 전력 복구 · 서린의 분양 편지가 도착했습니다.") : Message);
    S.Save();
}

void Deck(FAstroSession& S);
void Module(FAstroSession& S, int32 Index);
void Yard(FAstroSession& S);
void Hill(FAstroSession& S);
void Estate(FAstroSession& S);
}

bool Active(const FAstroSession& S, const FString& Kind)
{
    return S.Buildings.ContainsByPredicate([&Kind](const FAstroPart& P){ return P.bOn && P.Kind == Kind; });
}

bool Grant(FAstroSession& S, int32 Index)
{
    if (!S.Has(TEXT("accepted")) || Index < 0 || Index >= UE_ARRAY_COUNT(Rewards)) return false;
    const int32 Grants = S.Count(TEXT("grants"));
    if (Grants & (1 << Index)) return false;
    S.Set(TEXT("grants"), Grants | (1 << Index));
    return true;
}

TPair<FString,FString> NextGoal(const FAstroSession& S)
{
    const TCHAR* Terminal = TEXT("B-terminal");
    if (!S.Has(TEXT("accepted"))) return { TEXT("H-garam"), TEXT("가람과 건설 계약하기") };
    if (!S.Has(TEXT("deck"))) return { Terminal, TEXT("중앙 정비 데크 펼치기") };
    if (!S.Has(TEXT("b02")))
    {
        if (S.Has(TEXT("pinned")) && !S.Has(TEXT("record"))) return { TEXT("B-cache"), TEXT("능선 고도 기록 회수") };
        if (!Active(S, TEXT("solar"))) return { Terminal, TEXT("집광기 설치 · 가동") };
        if (!Active(S, TEXT("bench"))) return { Terminal, TEXT("공작대 설치 · 가동") };
        if (!S.Has(TEXT("blueprint"))) return { Terminal, TEXT("공작대에서 측량탑 도면 복원") };
        if (!S.Has(TEXT("supply"))) return { TEXT("B-supply"), TEXT("서쪽 보급품 회수") };
        if (!S.Has(TEXT("pinned")))
            return { Terminal, Active(S, TEXT("tower")) ? TEXT("측량탑에서 신호 고정") : TEXT("측량탑 설치 · 가동") };
        return { Terminal, TEXT("공작대에서 고도 기록 제출") };
    }
    if (!S.Has(TEXT("b03")))
    {
        if (!S.Has(TEXT("found-R"))) return { TEXT("B-rail"), TEXT("레일에서 이송 기록 회수") };
        if (!S.Has(TEXT("found-O"))) return { TEXT("B-wave"), TEXT("안테나 수신 기록 회수") };
        if (!S.Has(TEXT("decoded"))) return { Terminal, TEXT("공작대에서 증설 도면 해독") };
    }
    if (!S.Has(TEXT("b04")))
    {
        for (int32 I = 0; I < 2; ++I)
        {
            if (!S.Has(Invited[I])) continue;
            for (int32 J = 0; J < I + 2; ++J)
                if (!(S.Count(Tasks[I]) & (1 << J)))
                    return { FString(I ? TEXT("W-") : TEXT("D-")) + FString::FromInt(J + 1),
                        I ? TEXT("다온 · 풍향 표지 수리") : TEXT("단비 · 시험 회로 분리") };
        }
    }
    const bool bUpgrade = !S.Has(TEXT("b03"));
    const FIntVector Cost = bUpgrade ? Upgrade : Modules[4].Cost;
    if (bUpgrade || FindModule(S, 4) == INDEX_NONE)
    {
        const FIntVector Available = Stock(S);
        for (int32 I = 0; I < 3; ++I)
            if (Available[I] < Cost[I]) return { Depots[I].Id, TEXT("건설 자재 확보") };
    }
    if (bUpgrade) return { Terminal, TEXT("집광기 10kW 증설") };
    if (!S.Has(TEXT("b04"))) return { Terminal, TEXT("승무원실 가동 · 개인 의뢰 수락") };
    return { Terminal, TEXT("중앙 정비 데크 관리") };
}

namespace
{
void Reopen(FAstroSession& S, const FString& Message)
{
    Commit(S, Message);
    Deck(S);
}

void Toggle(FAstroSession& S, int32 Index)
{
    const int32 Slot = FindModule(S, Index);
    if (Slot == INDEX_NONE) return;
    const FModuleDef& Def = Modules[Index];
    const bool bTurningOn = !S.Buildings[Slot].bOn;
    if (bTurningOn && FreePower(S) + Def.Power < 0)
    {
        S.Notify(TEXT("전력이 부족합니다. 집광기를 가동하거나 다른 설비를 끄세요."));
        return Deck(S);
    }
    S.Buildings[Slot].bOn = bTurningOn;
    if (Index == 0 && !bTurningOn)
        for (FAstroPart& P : S.Buildings)
            if (const FModuleDef* Other = Lookup(P.Kind); Other && Other->Power < 0) P.bOn = false;
    Reopen(S, bTurningOn ? TEXT("전원을 켰습니다.") : TEXT("전원을 껐습니다."));
}

bool FreeCell(const FAstroSession& S, int32 Index, int32 X, int32 Z)
{
    const FModuleDef& Def = Modules[Index];
    if (X < 0 || X + Def.Size > 6 || Z < 0 || Z + Def.Size > 5) return false;
    if (Z <= 2 && Z + Def.Size > 2) return false;
    if (Def.Power && Z + Def.Size != 2 && Z != 3) return false;
    for (const FAstroPart& P : S.Buildings)
    {
        if (P.Kind == Def.Kind) continue;
        const FModuleDef* Other = Lookup(P.Kind);
        if (Other && X < P.X + Other->Size && P.X < X + Def.Size &&
            Z < P.Z + Other->Size && P.Z < Z + Def.Size) return false;
    }
    return true;
}

void Placement(FAstroSession& S, int32 Index, int32 Z = -1)
{
    const FModuleDef& Def = Modules[Index];
    S.Editing = FindModule(S,Index);
    FChoices Choices;
    if (Z < 0)
    {
        for (int32 Row = 0; Row < 5; ++Row)
        {
            for (int32 X = 0; X < 6; ++X)
            {
                if (!FreeCell(S, Index, X, Row)) continue;
                S.Drafts.Add({Def.Kind,X,Row,Row<2 ? 0 : 2});
                Choices.Add({FString::Printf(TEXT("%d행 · %s"), Row + 1, Row < 2 ? TEXT("남향") : TEXT("북향")),
                    [&S, Index, Row](){ Placement(S, Index, Row); }});
                break;
            }
        }
    }
    else
    {
        for (int32 X = 0; X < 6; ++X)
        {
            if (!FreeCell(S, Index, X, Z)) continue;
            S.Drafts.Add({Def.Kind,X,Z,Z<2 ? 0 : 2});
            Choices.Add({FString::Printf(TEXT("%c%d에 배치"), 'A' + X, Z + 1), [&S, Index, X, Z]()
            {
                const int32 Existing = FindModule(S, Index);
                if (!FreeCell(S, Index, X, Z)) return Deck(S);
                if (Existing == INDEX_NONE && !CanPay(Stock(S), Modules[Index].Cost)) return Deck(S);
                FAstroPart Part { Modules[Index].Kind, X, Z, Z < 2 ? 0 : 2, Modules[Index].Power >= 0 };
                if (Existing == INDEX_NONE) S.Buildings.Add(Part);
                else
                {
                    Part.bOn = S.Buildings[Existing].bOn;
                    S.Buildings[Existing] = Part;
                }
                Reopen(S, TEXT("배치 완료"));
            }});
        }
    }
    const FString Body = Choices.IsEmpty() ? TEXT("공간이 부족합니다. 다른 설비를 옮기거나 철거하세요.") :
        FString::Printf(TEXT("크기 %d×%d · 3행 중앙 통로\n접속면은 자동으로 통로를 향합니다. 빈칸의 왼쪽 위를 고르세요."), Def.Size, Def.Size);
    Choices.Add({TEXT("돌아가기"), [&S, Index](){ Module(S, Index); }});
    S.Panel(Def.Label, Body, MoveTemp(Choices));
}

void Bench(FAstroSession& S)
{
    FChoices Choices;
    auto AddRecord = [&S, &Choices](const TCHAR* Flag, const TCHAR* Label)
    {
        if (S.Has(Flag)) return;
        Choices.Add({Label, [&S, Flag, Label](){ S.Mark(Flag); Reopen(S, Label); }});
    };
    AddRecord(TEXT("blueprint"), TEXT("측량탑 도면 복원"));
    if (S.Has(TEXT("record")) && S.Has(TEXT("pinned"))) AddRecord(TEXT("b02"), TEXT("B02 · 고도 기록 제출"));
    if (S.Has(TEXT("b02")) && S.Has(TEXT("found-R")) && S.Has(TEXT("found-O")))
        AddRecord(TEXT("decoded"), TEXT("증설 도면 해독"));
    if (S.Count(TEXT("resolved"))) AddRecord(TEXT("calibrated"), TEXT("정비 도구 강화 · 스캔 반경 15m"));
    if (S.Has(TEXT("combo")))
    {
        AddRecord(Tuned[0], TEXT("단비의 펄스 조정"));
        AddRecord(Tuned[1], TEXT("다온의 송풍기 조정"));
    }
    Choices.Add({TEXT("데크로"), [&S](){ Deck(S); }});
    S.Panel(TEXT("공작대 · 기록 처리"), NextGoal(S).Value, MoveTemp(Choices));
}

void Module(FAstroSession& S, int32 Index)
{
    const FModuleDef& Def = Modules[Index];
    const int32 Slot = FindModule(S, Index);
    FChoices Choices;
    FString Body = Materials(Stock(S)) + TEXT("\n") + NextGoal(S).Value;
    if (Slot == INDEX_NONE)
    {
        Body += TEXT("\n필요 · ") + Materials(Def.Cost);
        if (Index == 2 && !S.Has(TEXT("blueprint"))) Body += TEXT("\n공작대에서 도면을 복원하세요.");
        else if (!CanPay(Stock(S), Def.Cost)) Body += TEXT("\n자재를 보충하세요.");
        else Choices.Add({TEXT("설치 위치 선택"), [&S, Index](){ Placement(S, Index); }});
    }
    else
    {
        const auto& P = S.Buildings[Slot];
        Body += FString::Printf(TEXT("\n%c%d · %+d kW · %s"), 'A'+P.X, P.Z+1, Def.Power +
            (Index == 0 && S.Count(TEXT("upgraded")) ? 4 : 0), P.bOn ? TEXT("가동 중") : TEXT("정지"));
        if (Index == 0 && S.Has(TEXT("decoded")) && !S.Count(TEXT("upgraded")))
        {
            Body += TEXT("\n증설 · ") + Materials(Upgrade);
            if (CanPay(Stock(S), Upgrade)) Choices.Add({TEXT("10 kW로 증설"), [&S]()
            {
                S.Set(TEXT("upgraded"), 1);
                S.Mark(TEXT("b03"));
                Reopen(S, TEXT("B03 완료 · 집광기 증설"));
            }});
        }
        if (P.bOn && Index == 1) Choices.Add({TEXT("기록 처리 · 도구 조정"), [&S](){ Bench(S); }});
        if (P.bOn && Index == 2 && S.Has(TEXT("b01")) && !S.Has(TEXT("pinned")))
            Choices.Add({TEXT("능선 신호 고정"), [&S](){ S.Mark(TEXT("pinned")); Reopen(S, TEXT("서쪽 바람길 개방")); }});
        if (P.bOn && Index == 3)
        {
            if (S.Count(TEXT("meal"))) Body += TEXT("\n휴대식 소지 중 · G로 사용");
            else if (S.Count(TEXT("growth")) < 240)
                Body += FString::Printf(TEXT("\n수확까지 %d초"), 240 - S.Count(TEXT("growth")));
            else Choices.Add({TEXT("휴대식 수확"), [&S]()
            {
                S.Set(TEXT("meal"), 1);
                S.Set(TEXT("growth"), 0);
                Reopen(S, TEXT("G로 휴대식을 사용하세요."));
            }});
        }
        if (P.bOn && Index == 4)
        {
            for (int32 I = 0; I < 2; ++I)
            {
                if (S.Has(Joined[I])) continue;
                if (!S.Has(Invited[I]))
                {
                    Choices.Add({I ? TEXT("다온 · 풍향 표지 3곳") : TEXT("단비 · 시험 회로 2곳"), [&S, I]()
                    {
                        if (!I && !S.Has(TEXT("found-R")))
                        {
                            S.Notify(TEXT("R 레일 회수함에서 먼저 이송 기록을 찾으세요."));
                            return Deck(S);
                        }
                        S.Mark(Invited[I]);
                        Reopen(S, I ? TEXT("능선의 풍향 표지를 수리하세요.") : TEXT("격납구 시험 회로를 분리하세요."));
                    }});
                    continue;
                }
                int32 Task = 0;
                while (Task < I+2 && S.Count(Tasks[I]) & (1 << Task)) ++Task;
                const FString Target = FString(I ? TEXT("W-") : TEXT("D-")) + FString::FromInt(Task+1);
                Choices.Add({FString(Members[I+1]) + TEXT(" · ") + Target, [&S, Target](){ S.GoTo(Target); }});
            }
        }
        if (P.bOn && Index == 5)
            Choices.Add({TEXT("수직 사출"), [&S, X = P.X, Z = P.Z]()
            {
                S.Relocate(FVector2D(8+2*X,7+2*Z));
                S.Launch(0);
            }});
        Choices.Add({P.bOn ? TEXT("전원 끄기") : TEXT("전원 켜기"), [&S, Index](){ Toggle(S, Index); }});
        Choices.Add({TEXT("다른 칸으로 이전"), [&S, Index](){ Placement(S, Index); }});
        Choices.Add({TEXT("철거"), [&S, Index]()
        {
            FIntVector Refund = Modules[Index].Cost;
            if (!Index && S.Count(TEXT("upgraded"))) Refund += Upgrade;
            S.Panel(TEXT("철거 확인"), TEXT("반환 · ") + Materials(Refund), {
                {TEXT("철거하고 회수"), [&S, Index]()
                {
                    const int32 SlotToRemove = FindModule(S, Index);
                    if (SlotToRemove == INDEX_NONE) return Deck(S);
                    S.Buildings.RemoveAt(SlotToRemove);
                    if (!Index)
                    {
                        S.Set(TEXT("upgraded"), 0);
                        for (FAstroPart& Other : S.Buildings)
                            if (const auto* D = Lookup(Other.Kind); D && D->Power < 0) Other.bOn = false;
                    }
                    Reopen(S, TEXT("철거와 자재 회수가 완료됐습니다."));
                }},
                {TEXT("취소"), [&S, Index](){ Module(S, Index); }}
            });
        }});
    }
    Choices.Add({TEXT("데크로"), [&S](){ Deck(S); }});
    S.Panel(Def.Label, Body, MoveTemp(Choices));
}

void Deck(FAstroSession& S)
{
    S.ShowSite(TEXT("deck"));
    FChoices Choices;
    for (int32 I = 0; I < (S.Has(TEXT("b02")) ? 6 : 3); ++I)
    {
        const int32 Slot = FindModule(S, I);
        FString Caption = Modules[I].Label;
        if (Slot != INDEX_NONE) Caption += S.Buildings[Slot].bOn ? TEXT(" · 켜짐") : TEXT(" · 꺼짐");
        Choices.Add({Caption, [&S, I](){ Module(S, I); }});
    }
    if (S.Has(TEXT("b02"))) Choices.Add({TEXT("표지등 관리"), [&S]()
    {
        FChoices Lamps;
        for (int32 I = 6; I < 9; ++I) Lamps.Add({Modules[I].Label, [&S, I](){ Module(S,I); }});
        Lamps.Add({TEXT("데크로"), [&S](){ Deck(S); }});
        S.Panel(TEXT("표지등"), TEXT("독립 전지를 사용합니다."), MoveTemp(Lamps));
    }});
    Choices.Add({TEXT("탐사 계속"), [](){}});
    const FString Body = Materials(Stock(S)) + FString::Printf(TEXT("\n여유 전력 %d kW\n"), FreePower(S)) + NextGoal(S).Value;
    S.Panel(TEXT("중앙 정비 데크"), Body, MoveTemp(Choices));
}

void Collect(FAstroSession& S, int32 Index)
{
    const FDepot& D = Depots[Index];
    FIntVector Loot = Owned(S);
    bool bEmpty = true;
    for (int32 I = 0; I < 3; ++I)
    {
        const int32 Taken = S.Count(D.Taken[I]);
        Loot[I] = FMath::Min(60-Loot[I], D.Payload[I]-Taken);
        S.Set(D.Taken[I], Taken+Loot[I]);
        bEmpty &= Taken+Loot[I] == D.Payload[I];
    }
    if (bEmpty)
    {
        S.Set(D.Bundles, S.Count(D.Bundles)+1);
        S.Set(D.Wait, 240);
        for (const TCHAR* Key : D.Taken) S.Set(Key, 0);
    }
    S.Mark(D.Found);
    if (Index == 2) S.Mark(TEXT("record"));
    Commit(S, Materials(Loot) + (bEmpty ? TEXT(" · 240초 후 보급") : TEXT(" · 창고 한도, 잔량 보관")));
}

void Cache(FAstroSession& S, int32 Index, int32 Position = 1, int32 Delay = 0)
{
    const FDepot& D = Depots[Index];
    if (!S.Has(TEXT("b01"))) return S.Notify(TEXT("중앙 정비 데크의 전력을 복구하세요."));
    if (S.Count(D.Wait)) return S.Notify(FString::Printf(TEXT("다음 보급까지 %d초"), S.Count(D.Wait)));
    if (Index == 0 && !S.Has(D.Found) && Position != 4)
    {
        FChoices Choices;
        if (Position <= 3) Choices.Add({TEXT("앞으로 2칸"), [&S, Position](){ Cache(S, 0, Position+2); }});
        if (Position > 1) Choices.Add({TEXT("뒤로 1칸"), [&S, Position](){ Cache(S, 0, Position-1); }});
        return S.Panel(D.Label, FString::Printf(TEXT("운반대 %d번 · 목표 4번\n폐프레임을 회수구에 맞추세요."), Position), MoveTemp(Choices));
    }
    if (Index == 1 && !S.Has(D.Found) && (Delay != 2 || Position != 2))
    {
        S.Panel(D.Label, FString::Printf(TEXT("지연 %d칸 · 감도 %d단\n기준은 지연 2칸, 감도 2단입니다."), Delay, Position), {
            {TEXT("지연 조정"), [&S, Position, Delay](){ Cache(S, 1, Position, (Delay+1)%4); }},
            {TEXT("감도 조정"), [&S, Position, Delay](){ Cache(S, 1, Position%3+1, Delay); }}
        });
        return;
    }
    FIntVector Remaining = D.Payload;
    for (int32 I = 0; I < 3; ++I) Remaining[I] -= S.Count(D.Taken[I]);
    S.Panel(D.Label, TEXT("회수함 잔량 · ") + Materials(Remaining) + TEXT("\n설치분 포함 자재별 한도 60개"), {
        {S.Has(D.Found) ? TEXT("자재 회수") : TEXT("기록과 자재 회수"), [&S, Index](){ Collect(S, Index); }}
    });
}

void TaskPanel(FAstroSession& S, int32 Companion, int32 Task, bool bBackup = false)
{
    const int32 Mask = S.Count(Tasks[Companion]);
    if (!S.Has(Invited[Companion])) return S.Notify(TEXT("승무원실에서 개인 의뢰를 수락하세요."));
    if (Mask & (1 << Task)) return S.Notify(TEXT("이미 점검했습니다."));
    auto Finish = [&S, Companion, Task, Mask]()
    {
        const int32 Completed = Mask | (1 << Task);
        S.Set(Tasks[Companion], Completed);
        S.Mark(FString(Companion ? TEXT("W-") : TEXT("D-")) + FString::FromInt(Task+1));
        const bool bJoined = Completed == (Companion ? 7 : 3);
        if (bJoined)
        {
            S.Mark(Joined[Companion]);
            S.Mark(TEXT("b04"));
        }
        Commit(S, FString(Members[Companion+1]) + (bJoined ? TEXT(" 합류 · 숫자 키로 교대하세요.") : TEXT(" · 점검 완료")));
    };
    if (!Companion)
    {
        FChoices Choices;
        if (!bBackup) Choices.Add({TEXT("예비 전지로 전환"), [&S, Task](){ TaskPanel(S, 0, Task, true); }});
        Choices.Add({TEXT("시험 회로 분리"), [&S, Finish, Task, bBackup]()
        {
            if (bBackup) return Finish();
            S.Notify(TEXT("보호 잠금 · 전지를 먼저 전환하세요."));
            TaskPanel(S, 0, Task);
        }});
        S.Panel(TEXT("단비 · 시험 회로"), bBackup ? TEXT("비상등이 예비 전지로 켜졌습니다.") :
            TEXT("비상등을 살려 둔 채 시험 회로만 분리하세요."), MoveTemp(Choices));
        return;
    }
    const TCHAR* Faults[] = { TEXT("모래가 끼어 날개가 멈췄습니다."), TEXT("신호 단자가 빠졌습니다."), TEXT("축전지 전압이 낮습니다.") };
    const TCHAR* Repairs[] = { TEXT("회전축 청소"), TEXT("신호선 연결"), TEXT("축전지 교체") };
    FChoices Choices;
    for (int32 I = 0; I < 3; ++I)
    {
        Choices.Add({Repairs[I], [&S, Finish, I, Task]()
        {
            if (I == Task) return Finish();
            S.Notify(TEXT("증상이 그대로입니다."));
            TaskPanel(S, 1, Task);
        }});
    }
    S.Panel(TEXT("다온 · 풍향 표지"), Faults[Task], MoveTemp(Choices));
}

bool CanLoad(const FAstroSession& S, int32 Stage)
{
    return Stage < 3 && S.Has(TEXT("b01")) && S.Count(TEXT("resolved")) &&
        !S.Count(TEXT("cargo")) && S.Count(TEXT("stage")) == Stage;
}

void LoadCargo(FAstroSession& S, int32 Stage)
{
    if (!CanLoad(S, Stage)) return;
    S.Set(TEXT("cargo"), Stage + 1);
    Commit(S, FString(Cargo[Stage]) + TEXT(" 적재 · H 남쪽 고지로 운송하세요."));
}

void Yard(FAstroSession& S)
{
    S.ShowSite(TEXT("yard"));
    FChoices Choices;
    if (CanLoad(S, 0)) Choices.Add({TEXT("강철 지지대 인수"), [&S](){ LoadCargo(S, 0); }});
    Choices.Add({S.Count(TEXT("resolved")) ? TEXT("모의 정비 입장") : TEXT("폐정비장 입장"), [&S](){ AstroDrone::Enter(S, false); }});
    Choices.Add({TEXT("수동 차단기로 이동"), [&S](){ AstroDrone::Enter(S, true); }});
    Choices.Add({TEXT("실외로"), [](){}});
    const FString Mode = S.Count(TEXT("resolved")) ? TEXT("정비 기록 확보 · 모의 정비에서는 보상을 다시 받지 않습니다.") :
        TEXT("제압하거나 차단기를 조작해 냉각 회로를 회수하세요.");
    S.Panel(TEXT("R · 폐정비장"), Mode + FString::Printf(
        TEXT("\nE로 제압을 시작하면 1.5초 뒤에 돌진합니다. 방향키와 Space로 예고선 밖으로 피하세요.\n냉각부가 열리면 %dm 안에서 E로 세 번 맞히거나 단비의 펄스와 다온의 송풍을 연계하세요."),
        S.Has(TEXT("calibrated")) ? 11 : 8), MoveTemp(Choices));
}

void Incident(FAstroSession& S, int32 Shift)
{
    struct FIncident
    {
        const TCHAR* Problem;
        const TCHAR* Left;
        const TCHAR* Right;
        int32 Correct;
    };
    static const FIncident Events[] = {
        { TEXT("홀수 등은 켜져 있습니다. 어느 회로를 연결할까요?"), TEXT("홀수 회로"), TEXT("짝수 회로"), 1 },
        { TEXT("빈 승강판이 12 kg을 가리킵니다."), TEXT("영점 조정"), TEXT("12 kg 추가 적재"), 0 },
        { TEXT("관측구 안테나 부품이 도착했습니다."), TEXT("O · 관측구"), TEXT("R · 격납구"), 0 },
        { TEXT("야간 착륙을 유지하면서 숙소 빛을 줄이세요."), TEXT("모든 등 끄기"), TEXT("경사로 등만 유지"), 1 }
    };
    FChoices Choices;
    for (int32 I = 0; I < 2; ++I)
    {
        Choices.Add({I ? Events[Shift].Right : Events[Shift].Left, [&S, I, Shift]()
        {
            if (I != Events[Shift].Correct)
            {
                S.Notify(TEXT("인계 내용을 다시 확인하세요."));
                return Incident(S, Shift);
            }
            S.Set(TEXT("events"), S.Count(TEXT("events")) | (1 << Shift));
            Commit(S, TEXT("교대 인계 완료 · 고지 사출 시 추진력 +10"));
            Hill(S);
        }});
    }
    S.Panel(TEXT("교대 사건"), Events[Shift].Problem, MoveTemp(Choices));
}

void Hill(FAstroSession& S)
{
    const int32 Stage = FMath::Clamp(S.Count(TEXT("stage")), 0, 3);
    const int32 Shift = static_cast<int32>(S.Seconds / 240) % 4;
    FChoices Choices;
    if (Stage < 3 && S.Count(TEXT("cargo")) == Stage + 1)
        Choices.Add({FString(Stages[Stage+1]) + TEXT(" 설치"), [&S, Stage]()
        {
            S.Set(TEXT("cargo"), 0);
            S.Set(TEXT("stage"), Stage+1);
            Commit(S, TEXT("고지 기지 확장 완료"));
            Hill(S);
        }});
    else if (Stage < 3) Choices.Add({TEXT("운송 경로 확인"), [&S](){ Menu(S); }});
    if (Stage >= 2 && !(S.Count(TEXT("events")) & (1 << Shift)))
        Choices.Add({TEXT("이번 교대 사건"), [&S, Shift](){ Incident(S, Shift); }});
    if (Stage == 3) Choices.Add({TEXT("고지 사출"), [&S]()
    {
        S.Relocate(FVector2D(16,114));
        S.Energy = FMath::Min(100.f, S.Energy + Bits(S.Count(TEXT("events"))) * 10.f);
        S.Launch(0);
    }});
    S.Panel(TEXT("H · 남쪽 고지 기지"), FString::Printf(TEXT("%s · %d / 3\n교대 사건 %d / 4 · 사출 추진력 +%d"),
        Stages[Stage], Stage, Bits(S.Count(TEXT("events"))), 10*Bits(S.Count(TEXT("events")))), MoveTemp(Choices));
}
}

void FinishRepair(FAstroSession& S, int32 Method)
{
    if (!S.Count(TEXT("resolved")))
    {
        S.Set(TEXT("resolved"), Method);
        Commit(S, TEXT("정비 부품 획득 · 중앙 공작대에서 도구를 강화하세요."));
    }
    else S.Notify(TEXT("모의 정비 완료"));
    Yard(S);
}

void Menu(FAstroSession& S)
{
    if (!S.Has(TEXT("H02"))) return S.Notify(TEXT("서린과 대화하고 에어록 훈련을 마치세요."));
    if (!S.Has(TEXT("accepted")))
    {
        S.Panel(TEXT("가람 · 작업장 전기 공사"), TEXT("기록실 북동쪽에 빈 정비 부지가 있어요. 측량탑까지 살리면 능선에서 돌아오는 길도 보일 거예요.\n초기 자재 · 합금재 8 · 회로 4 · 섬유 2"), {
            {TEXT("건설 의뢰 수락"), [&S](){ S.Mark(TEXT("accepted")); Commit(S,TEXT("건설 계약 체결 · 현장 의뢰 6건이 열렸습니다.")); }},
            {TEXT("나중에"), [](){}}
        });
        return;
    }
    const auto Goal = NextGoal(S);
    const int32 Stage = FMath::Clamp(S.Count(TEXT("stage")), 0, 3);
    const bool bDeliver = S.Count(TEXT("cargo")) != 0 || Stage == 3;
    const FString Target = !S.Count(TEXT("resolved")) ? TEXT("P2-yard") :
        !S.Has(TEXT("b01")) ? TEXT("B-terminal") : bDeliver ? TEXT("P2-hill") : CargoSites[Stage];
    const FString Route = !S.Count(TEXT("resolved")) ? TEXT("폐정비장 드론 정지") :
        !S.Has(TEXT("b01")) ? TEXT("중앙 전력 복구") : Stage == 3 ? TEXT("고지 기지") :
        FString(Cargo[Stage]) + (bDeliver ? TEXT(" 전달") : TEXT(" 인수"));
    FChoices Choices;
    Choices.Add({Goal.Value, [&S, Goal](){ S.GoTo(Goal.Key); }});
    Choices.Add({TEXT("중앙 정비 데크"), [&S](){ S.GoTo(TEXT("B-terminal")); }});
    Choices.Add({TEXT("원정 · ") + Route, [&S, Target](){ S.GoTo(Target); }});
    if (Stage >= 2) Choices.Add({TEXT("고지 기지로 전송"), [&S]()
    {
        S.Zone = TEXT("H");
        S.Mark(TEXT("visit-H"));
        S.Relocate(FVector2D(2,114));
        S.Save();
    }});
    if (S.Has(TEXT("b01")))
    {
        Choices.Add({TEXT("내 부지"), [&S](){ Home(S); }});
        for (const auto& D : Depots)
            Choices.Add({FString::Printf(TEXT("%s · %d초"), D.Label, S.Count(D.Wait)), [&S, Id = FString(D.Id)](){ S.GoTo(Id); }});
    }
    S.Panel(TEXT("기지와 원정대"), Materials(Stock(S)) + TEXT("\n남쪽 고지 · ") + Stages[Stage] +
        TEXT("\n교대 1~3 · 기술 C · 휴대식 G"), MoveTemp(Choices));
}

bool Interact(FAstroSession& S, const FString& Id)
{
    const bool bDanbi = Id == TEXT("D-1") || Id == TEXT("D-2");
    const bool bDaon = Id == TEXT("W-1") || Id == TEXT("W-2") || Id == TEXT("W-3");
    if (!bDanbi && !bDaon && !Id.StartsWith(TEXT("B-")) && !Id.StartsWith(TEXT("P2-"))) return false;
    if (!S.Has(TEXT("accepted"))) Menu(S);
    else if (bDanbi || bDaon) TaskPanel(S, bDaon ? 1 : 0, Id[2] - '1');
    else if (Id == TEXT("B-terminal"))
    {
        if (S.Has(TEXT("deck"))) Deck(S);
        else S.Panel(TEXT("중앙 정비 데크"), TEXT("작업장 12 × 10m · 3행은 중앙 통로입니다.\n") + Materials(Stock(S)), {
            {TEXT("데크 펼치기"), [&S](){ S.Mark(TEXT("deck")); Reopen(S, TEXT("데크 전개 완료")); }}
        });
    }
    else if (Id == TEXT("B-supply"))
    {
        if (S.Has(TEXT("supply"))) S.Notify(TEXT("이미 회수했습니다."));
        else S.Panel(TEXT("서쪽 보급품"), TEXT("측량탑 자재 · 합금재 2 · 회로 2 · 섬유 1"), {
            {TEXT("보급품 회수"), [&S](){ S.Mark(TEXT("supply")); Commit(S, TEXT("측량탑 자재 확보")); }}
        });
    }
    else if (Id == TEXT("P2-yard")) Yard(S);
    else if (Id == TEXT("P2-hill")) Hill(S);
    else if (Id == TEXT("B-fan"))
        S.Panel(TEXT("능선 송풍기"), TEXT("반경 5m 안에서 단비의 유도 펄스(2 → C)와 다온의 송풍(3 → C)을 연계하세요. 상승류는 8초간 유지됩니다."));
    else
    {
        for (int32 I = 0; I < 3; ++I)
        {
            if (Id != Depots[I].Id) continue;
            if (I && CanLoad(S, I))
                S.Panel(Depots[I].Label, TEXT("특송 화물과 일반 보급품을 따로 회수할 수 있습니다."), {
                    {FString(Cargo[I]) + TEXT(" 인수"), [&S, I](){ LoadCargo(S, I); }},
                    {TEXT("일반 회수함"), [&S, I](){ Cache(S, I); }}
                });
            else Cache(S, I);
            return true;
        }
        return false;
    }
    return true;
}

void Tick(FAstroSession& S, float Dt)
{
    static const FString Restored(TEXT("b01"));
    if (!S.Has(Restored) || Dt <= 0) return;
    const int32 Previous = static_cast<int32>(S.BaseClock * 10);
    S.BaseClock += Dt;
    const int32 Seconds = static_cast<int32>(S.BaseClock);
    S.BaseClock -= Seconds;
    const int32 Tenths = Seconds*10 + static_cast<int32>(S.BaseClock * 10) - Previous;
    if (Tenths <= 0) return;
    if (S.Has(TEXT("b02")))
    {
        static const FString Timers[] = {
            Cooldowns[0], Cooldowns[1], Cooldowns[2], TEXT("swapWait"), TEXT("wind"), TEXT("pulse"), TEXT("lift"), TEXT("reading")
        };
        for (const FString& Timer : Timers)
        {
            const int32 Remaining = S.Count(Timer);
            if (Remaining > 0) S.Set(Timer, FMath::Max(0, Remaining - Tenths));
        }
    }
    if (!Seconds) return;
    bool bReady = false;
    for (const FDepot& D : Depots)
    {
        const int32 Wait = S.Count(D.Wait);
        if (!Wait) continue;
        S.Set(D.Wait, FMath::Max(0, Wait-Seconds));
        bReady |= Wait <= Seconds;
    }
    const int32 Growth = S.Count(TEXT("growth"));
    if (Growth < 240 && Active(S, TEXT("garden")))
    {
        S.Set(TEXT("growth"), FMath::Min(240, Growth+Seconds));
        bReady |= Growth+Seconds >= 240;
    }
    if (bReady) S.Notify(TEXT("재보급 또는 수확 준비 완료 · 기지에서 확인하세요."));
}

void Hotkey(FAstroSession& S, int32 Key)
{
    if (!S.Has(TEXT("b02")) || (S.Site != TEXT("field") && !S.Drone.bActive) || !S.Interior.IsEmpty()) return;
    if (S.Drone.bActive && (Key == 5 || S.Drone.Phase == TEXT("offline"))) return;
    const int32 Current = FMath::Clamp(S.Count(TEXT("member")), 0, 2);
    if (Key >= 1 && Key <= 3)
    {
        const int32 Next = Key-1;
        if (Current == Next || S.Count(TEXT("swapWait"))) return;
        if (Next && !S.Has(Joined[Next-1])) return S.Notify(TEXT("승무원실에서 개인 의뢰를 마치세요."));
        S.Set(TEXT("member"), Next);
        S.Set(TEXT("swapWait"), 5);
        S.Notify(FString(Members[Next]) + TEXT(" 교대"));
    }
    else if (Key == 4)
    {
        if (S.Drone.bActive && S.Drone.Phase == TEXT("idle"))
            return S.Notify(TEXT("드론 제압을 시작한 뒤 기술을 사용하세요."));
        if (const int32 Remaining = S.Count(Cooldowns[Current]))
            return S.Notify(FString::Printf(TEXT("기술 재사용까지 %.1f초"), Remaining/10.0));
        S.Set(Cooldowns[Current], Current == 0 ? 120 : 100);
        if (S.Drone.bActive) return AstroDrone::Ability(S, Current);
        if (!Current)
        {
            S.Set(TEXT("reading"), 80);
            S.Notify(TEXT("기류 판독 · 8초"));
        }
        else if (Current == 1)
        {
            S.Set(TEXT("pulse"), S.Has(Tuned[0]) ? 80 : 60);
            S.Notify(TEXT("유도 펄스 · 능선 송풍기에서 다온으로 교대하세요."));
        }
        else
        {
            S.Set(TEXT("wind"), S.Has(Tuned[1]) ? 60 : 40);
            if (S.Count(TEXT("pulse")) && FVector2D::DistSquared(S.Position, FVector2D(-88,20)) <= 25)
            {
                S.Set(TEXT("lift"), 80);
                S.Mark(TEXT("combo"));
                S.Notify(TEXT("상승류 연결 · 지금 점프하세요!"));
            }
            else S.Notify(TEXT("순풍 · 이동 속도 40% 증가"));
        }
    }
    else if (Key == 5)
    {
        if (!S.Count(TEXT("meal"))) return S.Notify(TEXT("재배실에서 휴대식을 수확하세요."));
        if (!S.Grounded || S.Energy >= 100) return S.Notify(TEXT("지상에서 추진력이 부족할 때 사용하세요."));
        S.Set(TEXT("meal"), 0);
        S.Energy = FMath::Min(100.f, S.Energy + 40.f);
        S.Notify(TEXT("휴대식 사용 · 추진력 회복"));
    }
}

namespace
{
struct FPieceDef
{
    const TCHAR* Kind;
    const TCHAR* Name;
    int32 Cost;
};

const FPieceDef Catalogue[] = {
    { TEXT("floor"), TEXT("바닥"), 5 }, { TEXT("wall"), TEXT("벽"), 8 },
    { TEXT("window"), TEXT("창벽"), 12 }, { TEXT("door"), TEXT("출입문"), 12 },
    { TEXT("roof"), TEXT("지붕"), 5 }, { TEXT("bed"), TEXT("침대"), 20 },
    { TEXT("desk"), TEXT("책상"), 15 }, { TEXT("planter"), TEXT("화분"), 8 },
    { TEXT("lamp"), TEXT("조명"), 5 }, { TEXT("sofa"), TEXT("소파"), 18 }
};

const FPieceDef* PieceDef(const FString& Kind)
{
    for (const FPieceDef& Def : Catalogue)
        if (Kind == Def.Kind) return &Def;
    return nullptr;
}

int32 Budget(const FAstroSession& S)
{
    int32 Remaining = 1000;
    for (const auto& P : S.Pieces)
        if (const auto* Def = PieceDef(P.Kind)) Remaining -= Def->Cost;
    return Remaining;
}

// Canonicalise both sides of a shared wall. Floor, roof and furniture
// occupy independent slots in the same tile.
int32 SlotFor(const FAstroPart& P)
{
    const int32 Cell = P.Z*10 + P.X;
    if (P.Kind == TEXT("floor")) return Cell;
    if (P.Kind == TEXT("roof")) return Cell+100;
    if (P.Kind == TEXT("door") || P.Kind == TEXT("wall") || P.Kind == TEXT("window"))
    {
        if (P.Turn == 0 || P.Turn == 2) return 300 + Cell + (P.Turn == 2 ? 10 : 0);
        return 410 + P.X*10 + P.Z + (P.Turn == 1 ? 10 : 0);
    }
    return 200 + Cell;
}

FString Conflict(const FAstroSession& S, const FAstroPart& Part, int32 Edit)
{
    const int32 Slot = SlotFor(Part);
    bool bFloor = Part.Kind == TEXT("floor");
    for (int32 I = 0; I < S.Pieces.Num(); ++I)
    {
        if (I == Edit) continue;
        const FAstroPart& P = S.Pieces[I];
        if (SlotFor(P) == Slot) return TEXT("이 칸 또는 모서리는 이미 사용 중입니다.");
        if (P.Kind == TEXT("floor") && P.X == Part.X && P.Z == Part.Z) bFloor = true;
    }
    if (!bFloor) return TEXT("바닥을 먼저 설치하세요.");
    if (Edit == INDEX_NONE)
    {
        const auto* Def = PieceDef(Part.Kind);
        if (!Def || Def->Cost > Budget(S)) return TEXT("건축 자재가 부족합니다.");
    }
    return {};
}

bool HasAttachments(const FAstroSession& S, const FAstroPart& Floor)
{
    return Floor.Kind == TEXT("floor") && S.Pieces.ContainsByPredicate([&Floor](const FAstroPart& P)
    {
        return P.Kind != TEXT("floor") && P.X == Floor.X && P.Z == Floor.Z;
    });
}

void PositionPiece(FAstroSession& S, FAstroPart Part, int32 Edit)
{
    const auto* Def = PieceDef(Part.Kind);
    if (!Def) return Estate(S);
    const FString Error = Conflict(S, Part, Edit);
    S.Editing = Edit;
    S.Drafts.Add(Part);
    S.bPlacementBlocked = !Error.IsEmpty();
    FChoices Choices;
    if (Error.IsEmpty()) Choices.Add({TEXT("이 위치에 확정"), [&S, Part, Edit]()
    {
        if (Edit == INDEX_NONE) S.Pieces.Add(Part);
        else if (S.Pieces.IsValidIndex(Edit)) S.Pieces[Edit] = Part;
        Commit(S, TEXT("배치 완료"));
        Estate(S);
    }});
    const TCHAR* Directions[] = { TEXT("북"), TEXT("동"), TEXT("남"), TEXT("서") };
    const int32 DX[] = {0,1,0,-1}, DZ[] = {-1,0,1,0};
    for (int32 I = 0; I < 4; ++I)
    {
        FAstroPart Next = Part;
        Next.X += DX[I];
        Next.Z += DZ[I];
        if (Next.X < 0 || Next.X > 9 || Next.Z < 0 || Next.Z > 9) continue;
        Choices.Add({FString(Directions[I]) + TEXT("쪽 한 칸"), [&S, Next, Edit](){ PositionPiece(S, Next, Edit); }});
    }
    if (Part.Kind != TEXT("floor") && Part.Kind != TEXT("roof"))
        Choices.Add({TEXT("90° 회전"), [&S, Part, Edit]() mutable
        {
            Part.Turn = (Part.Turn+1)%4;
            PositionPiece(S, Part, Edit);
        }});
    Choices.Add({TEXT("취소"), [&S](){ Estate(S); }});
    const FString Body = FString::Printf(TEXT("위치 %c%d · %s향 · 잔여 자재 %d\n"), 'A'+Part.X, Part.Z+1, Directions[Part.Turn], Budget(S));
    S.Panel(Def->Name, Body + (Error.IsEmpty() ? FString(TEXT("배치 가능")) : Error), MoveTemp(Choices));
}

void CataloguePage(FAstroSession& S, int32 Page)
{
    FChoices Choices;
    for (int32 I = Page*5; I < Page*5+5; ++I)
    {
        const auto& Def = Catalogue[I];
        Choices.Add({FString::Printf(TEXT("%s · %d점"),Def.Name, Def.Cost), [&S, I]()
        {
            int32 X = 4, Z = 4;
            if (!S.Pieces.IsEmpty())
            {
                X = S.Pieces.Last().X;
                Z = S.Pieces.Last().Z;
            }
            PositionPiece(S, {Catalogue[I].Kind, X, Z}, INDEX_NONE);
        }});
    }
    Choices.Add({TEXT("부지로"), [&S](){ Estate(S); }});
    S.Panel(Page ? TEXT("가구") : TEXT("골조"), FString::Printf(TEXT("잔여 건축 자재 %d점"), Budget(S)), MoveTemp(Choices));
}

void ManagePieces(FAstroSession& S, int32 Offset)
{
    FChoices Choices;
    for (int32 I = Offset; I < FMath::Min(S.Pieces.Num(), Offset+5); ++I)
    {
        const FAstroPart& P = S.Pieces[I];
        const auto* Def = PieceDef(P.Kind);
        if (!Def) continue;
        Choices.Add({FString::Printf(TEXT("%c%d · %s · %d°"), 'A'+P.X, P.Z+1, Def->Name, P.Turn*90), [&S, I]()
        {
            const FAstroPart& Target = S.Pieces[I];
            if (HasAttachments(S, Target))
            {
                S.Notify(TEXT("바닥에 있는 다른 부품부터 이동하거나 철거하세요."));
                return Estate(S);
            }
            S.Panel(TEXT("부품 관리"), TEXT("철거 시 자재를 모두 돌려받습니다."), {
                {TEXT("이전 · 회전"), [&S, I](){ PositionPiece(S, S.Pieces[I], I); }},
                {TEXT("철거"), [&S, I](){ S.Pieces.RemoveAt(I); Commit(S, TEXT("자재 반환 완료")); Estate(S); }},
                {TEXT("취소"), [&S](){ Estate(S); }}
            });
        }});
    }
    if (Offset) Choices.Add({TEXT("이전"), [&S, Offset](){ ManagePieces(S, Offset-5); }});
    if (Offset+5 < S.Pieces.Num()) Choices.Add({TEXT("다음"), [&S, Offset](){ ManagePieces(S, Offset+5); }});
    Choices.Add({TEXT("부지로"), [&S](){ Estate(S); }});
    S.Panel(TEXT("설치한 부품"), FString::Printf(TEXT("%d개 · 잔여 자재 %d점"), S.Pieces.Num(), Budget(S)), MoveTemp(Choices));
}

void Estate(FAstroSession& S)
{
    S.ShowSite(S.Plot);
    FChoices Choices;
    Choices.Add({TEXT("골조 설치"), [&S](){ CataloguePage(S,0); }});
    Choices.Add({TEXT("가구 배치"), [&S](){ CataloguePage(S,1); }});
    if (!S.Pieces.IsEmpty()) Choices.Add({TEXT("부품 이전 · 철거"), [&S](){ ManagePieces(S,0); }});
    Choices.Add({TEXT("내 집 둘러보기"), [&S](){ S.ShowSite(TEXT("tour")); }});
    Choices.Add({TEXT("기지로"), [](){}});
    S.Panel(S.Plot == TEXT("grove") ? TEXT("벚꽃 호숫가") : TEXT("외곽 정박지"),
        FString::Printf(TEXT("10 × 10칸 · 건축 자재 %d / 1000점\n바닥 위에 벽과 문, 지붕, 가구를 배치하세요."), Budget(S)), MoveTemp(Choices));
}

void Preview(FAstroSession& S, const FString& Theme)
{
    S.ShowSite(Theme);
    const bool bGrove = Theme == TEXT("grove");
    S.Panel(bGrove ? TEXT("벚꽃 호숫가") : TEXT("외곽 정박지"),
        bGrove ? TEXT("벚나무가 핀 섬과 호수가 보입니다.\n분양 후에는 부지를 바꿀 수 없습니다.") :
        TEXT("정박지 위로 고리 행성이 떠오릅니다.\n분양 후에는 부지를 바꿀 수 없습니다."), {
        {TEXT("500크레딧으로 계약"), [&S, Theme]()
        {
            if (!S.Plot.IsEmpty()) return Estate(S);
            S.Plot = Theme;
            Commit(S, TEXT("분양 완료 · 건축 자재 1000점 지급"));
            Estate(S);
        }},
        {TEXT("다른 부지 답사"), [&S, bGrove](){ Preview(S, bGrove ? TEXT("orbit") : TEXT("grove")); }},
        {TEXT("나중에 결정"), [](){}}
    });
}
}

void Home(FAstroSession& S)
{
    if (!S.Has(TEXT("b01")))
    {
        S.Panel(TEXT("서린 · 분양 대기 명단"), TEXT("측량탑이 켜지면 네 몫의 열쇠를 받아 올게. 작업장 복구부터 도와줘."), {
            {TEXT("작업장 의뢰 보기"), [&S](){ Menu(S); }}
        });
        return;
    }
    if (!S.Plot.IsEmpty()) return Estate(S);
    const int32 Earned = 500 + 200*(S.Has(TEXT("b02")) + S.Has(TEXT("b03")) + S.Has(TEXT("b04"))) +
        100*Bits(S.Count(TEXT("grants")));
    S.Panel(TEXT("서린의 분양 편지"),
        FString::Printf(TEXT("어젯밤에 탑이 켜지는 걸 봤어. 덕분에 외곽 두 곳의 측량이 끝났어. 하나는 호숫가고 다른 하나는 궤도 정박지야.\n보유 %d크레딧 · 분양가 500크레딧"), Earned), {
        {TEXT("벚꽃 호숫가 답사"), [&S](){ Preview(S, TEXT("grove")); }},
        {TEXT("외곽 정박지 답사"), [&S](){ Preview(S, TEXT("orbit")); }}
    });
}
}
