#include "AstroSession.h"

#include "AstroStory.h"

namespace
{
void Dismiss(FAstroSession& S)
{
    S.Title.Reset();
    S.Body.Reset();
    S.Choices.Reset();
    S.Drafts.Reset();
    S.Editing = INDEX_NONE;
    S.bPlacementBlocked = false;
    ++S.MenuRevision;
}

void LeavePreview(FAstroSession& S)
{
    if (!S.Drone.bActive && S.Title.IsEmpty() && S.Site != TEXT("field") && S.Site != TEXT("tour"))
        S.ShowSite(TEXT("field"));
}
}

const FAstroPoint* FAstroSession::Find(const FString& Id) const
{
    if (Id.IsEmpty()) return nullptr;
    const FAstroPoint* Best = nullptr;
    for (const auto& Point : Points)
    {
        if (Point.Id != Id) continue;
        if (Point.Kind == TEXT("facility"))
        {
            if (!Best) Best = &Point;
            continue;
        }
        if (Point.Kind != TEXT("entrance")) return &Point;
        // Multiple doors share a building ID. Prefer the nearest walkable entrance.
        if (!Best || Best->Kind != TEXT("entrance") ||
            FVector2D::DistSquared(Position, Point.Position) < FVector2D::DistSquared(Position, Best->Position))
            Best = &Point;
    }
    return Best;
}

bool FAstroSession::Available(const FAstroPoint& Point) const
{
    if (Point.Kind != TEXT("construction")) return true;
    const FString& Id = Point.Id;
    if (Id == TEXT("B-terminal")) return Has(TEXT("H02"));
    if (Id == TEXT("B-supply")) return Has(TEXT("accepted")) && !Has(TEXT("supply"));
    if (Id == TEXT("B-fan")) return Has(TEXT("b02"));
    if (Id.StartsWith(TEXT("P2-"))) return Has(TEXT("accepted"));
    if (Id.Len()==3 && Id[1]=='-' && Id[2]>='1' && Id[2]<='3')
    {
        const int32 Mask = 1 << (Id[2]-'1');
        if (Id[0]=='D') return Has(TEXT("invited-danbi")) && !(Count(TEXT("tasks-danbi")) & Mask);
        if (Id[0]=='W') return Has(TEXT("invited-daon")) && !(Count(TEXT("tasks-daon")) & Mask);
    }
    return Has(TEXT("b01"));
}

void FAstroSession::Set(const FString& Key, int32 Value)
{
    if (Count(Key) == Value) return;
    if (Value == 0) Counts.Remove(Key);
    else Counts.Add(Key, Value);

    // Countdown changes must not trigger a rebuild of the settlement or avatar.
    if (Key == TEXT("member") || Key == TEXT("stage") || Key == TEXT("events") ||
        Key == TEXT("upgraded") || Key == TEXT("cargo") || Key == TEXT("resolved") ||
        Key == TEXT("pin") || Key == TEXT("grants") || Key.StartsWith(TEXT("tasks-")))
        ++Revision;
}

void FAstroSession::Panel(const FString& Heading, const FString& Text, TArray<FAstroChoice> Actions)
{
    Stop();
    Title = Heading;
    Body = Text;
    if (Actions.IsEmpty()) Actions.Add({ TEXT("확인"), []() {} });
    Choices = MoveTemp(Actions);
    PanelTime = RealTime;
    ++MenuRevision;
}

void FAstroSession::Choose(int32 Index)
{
    if (!Choices.IsValidIndex(Index)) return;
    // A choice can open another page and replace the entire choice array.
    auto Action = MoveTemp(Choices[Index].Action);
    Dismiss(*this);
    if (Action) Action();
    LeavePreview(*this);
}

void FAstroSession::Close()
{
    Dismiss(*this);
    LeavePreview(*this);
}

void FAstroSession::Notify(const FString& Message)
{
    Toast = Message;
    ToastEnd = RealTime + 3.5;
}

void FAstroSession::Travel(const FString& Destination)
{
    FVector2D Spawn;
    if (Destination == TEXT("H")) Spawn = FVector2D(0, 92);
    else if (Destination == TEXT("S")) Spawn = FVector2D(-77, 8);
    else if (Destination == TEXT("R")) Spawn = FVector2D(76, 11);
    else if (Destination == TEXT("O")) Spawn = FVector2D(0, -78);
    else return;
    Zone = Destination;
    Mark(FString(TEXT("visit-")) + Zone);
    Relocate(Spawn);
    Save();
}

void FAstroSession::GoTo(const FString& Id)
{
    const auto* Point = Find(Id);
    if (!Point || !Navigate)
    {
        Notify(TEXT("목적지를 찾을 수 없습니다."));
        return;
    }
    if (AstroStory::IsRacing(*this) && Id == AstroStory::Target(*this))
    {
        Face(Point->Position);
        return;
    }
    if (Site != TEXT("field") && Site != TEXT("tour")) ShowSite(TEXT("field"));
    Relay = {};
    Stop();
    Face(Point->Position);
    Navigate(*Point);
}

void FAstroSession::Journal()
{
    AstroStory::Journal(*this);
}

void FAstroSession::Stop()
{
    Path.Reset();
    Speed = 0;
    Sprinting = false;
}

void FAstroSession::Relocate(const FVector2D& To)
{
    Stop();
    Relay = {};
    Site = TEXT("field");
    Interior.Reset();
    Position = To;
    Vertical = 0;
    Altitude = 0;
    Yaw = 0;
    Gliding = false;
    Grounded = true;
    bTeleported = true;
    ++Revision;
}

void FAstroSession::Launch(int32 Bonus)
{
    Stop();
    Relay = {};
    Grounded = false;
    Gliding = false;
    Vertical = 22.f + Bonus * .12f;
    Notify(TEXT("사출 중 · 정점에서 점프를 눌러 활공하세요."));
}

void FAstroSession::Face(const FVector2D& At)
{
    const FVector2D Direction = At - Position;
    if (!Direction.IsNearlyZero())
        Yaw = static_cast<float>(FMath::RadiansToDegrees(FMath::Atan2(Direction.X, -Direction.Y)));
}

void FAstroSession::ShowSite(const FString& Name)
{
    Stop();
    Relay = {};
    Site = Name;
    if (Name == TEXT("tour")) Local = FVector2D(0, 11);
    ++Revision;
}
