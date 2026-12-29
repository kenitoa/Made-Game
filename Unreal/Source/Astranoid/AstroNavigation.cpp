#include "AstroNavigation.h"
#include "AstroSession.h"
#include "AstroWorld.h"

namespace
{
constexpr int32 Barrier = 149;
constexpr int32 Border = Barrier + 1;
constexpr int32 Side = 2 * Border + 1;
constexpr int32 Regions = 20;
constexpr float Deck = 4.8f;
constexpr float Highland = 19.48f;
const FString DeckFlag(TEXT("deck"));
const FString HillStage(TEXT("stage"));
const FString CargoCount(TEXT("cargo"));
const FString FanFlag(TEXT("b02"));

int32 Region(double Coordinate)
{
    return FMath::Clamp(FMath::FloorToInt32(Coordinate / 16) + Regions / 2, 0, Regions - 1);
}

int32 Cell(int32 X, int32 Z)
{
    return (Z + Border) * Side + X + Border;
}

FVector2D PositionOf(int32 Index)
{
    return FVector2D(Index % Side - Border, Index / Side - Border);
}

bool Inside(FVector2D P, double X, double Z, double HalfWidth, double HalfDepth)
{
    return FMath::Abs(P.X - X) < HalfWidth && FMath::Abs(P.Y - Z) < HalfDepth;
}

bool LocalBox(double X, double Z, double HalfWidth, double HalfDepth)
{
    const double DX = FMath::Max(0., FMath::Abs(X) - HalfWidth);
    const double DZ = FMath::Max(0., FMath::Abs(Z) - HalfDepth);
    return DX * DX + DZ * DZ < .22 * .22;
}
}

void FAstroNavigation::Build(const FAstroWorld& World, const FAstroSession& Session)
{
    Landscape = &World;
    State = &Session;
    Stations.Reset();
    Obstacles.Reset();
    Obstacles.SetNum(Regions * Regions);
    Layout.Reset();
    Layout.SetNumZeroed(Side * Side);
    // A solid border allows all eight neighbour lookups with no row wrap.
    for (int32 I = 0; I < Side; ++I)
    {
        Layout[I] = Layout[(Side - 1) * Side + I] = 1;
        Layout[I * Side] = Layout[I * Side + Side - 1] = 1;
    }
    for (const FAstroPoint& Point : Session.Points)
    {
        if (Point.Kind == TEXT("entrance") || Point.Kind == TEXT("signal") || Point.Kind == TEXT("collectible")
            || Point.Id.StartsWith(TEXT("P2-")) || Point.Id == TEXT("B-fan")) continue;
        if (Point.Kind == TEXT("construction"))
        {
            Stations.Add(&Point);
            continue;
        }
        const double Radius = Point.Kind == TEXT("facility") ? Point.Radius + .3 :
            Point.Kind == TEXT("npc") ? .62 : .73;
        AddObstacle(FVector(Point.Position.X, Point.Position.Y, Radius));
    }
    for (const FVector& Tree : World.Trees) AddObstacle(Tree);
    SyncStations();
}

void FAstroNavigation::SyncStations()
{
    ActiveStations.Reset();
    for (const auto* Point:Stations)
        if (State->Available(*Point)) ActiveStations.Add(Point->Position);
}

void FAstroNavigation::AddObstacle(FVector Circle)
{
    const double Reach = Circle.Z + .8;
    for (int32 J = Region(Circle.Y - Reach); J <= Region(Circle.Y + Reach); ++J)
        for (int32 I = Region(Circle.X - Reach); I <= Region(Circle.X + Reach); ++I)
            Obstacles[J * Regions + I].Add(Circle);

    const int32 Left = FMath::CeilToInt32(Circle.X - Reach), Right = FMath::FloorToInt32(Circle.X + Reach);
    const int32 Top = FMath::CeilToInt32(Circle.Y - Reach), Bottom = FMath::FloorToInt32(Circle.Y + Reach);
    for (int32 Z = FMath::Max(-Barrier, Top); Z <= FMath::Min(Barrier, Bottom); ++Z)
    {
        for (int32 X = FMath::Max(-Barrier, Left); X <= FMath::Min(Barrier, Right); ++X)
        {
            if (FMath::Square(X - Circle.X) + FMath::Square(Z - Circle.Y) < Reach * Reach)
                Layout[Cell(X, Z)] = 1;
        }
    }
}

float FAstroNavigation::Ground(FVector2D P) const
{
    if (P.X >= 1 && P.X <= 18)
    {
        if (FMath::Abs(P.Y - 10) <= 5 && State->Has(DeckFlag))
        {
            if (P.X >= 6)
            {
                for (const FAstroPart& Part : State->Buildings)
                {
                    if (Part.Kind != TEXT("launch")) continue;
                    const FVector2D Offset = P - FVector2D(8 + 2 * Part.X, 7 + 2 * Part.Z);
                    if (FMath::Abs(Offset.X) < 1.9 && FMath::Abs(Offset.Y) < 1.9)
                        return Deck + (Offset.SizeSquared() < 1.6 ? .53f : Offset.SizeSquared() < 2.97 ? .47f : .24f);
                }
                return Deck;
            }
            if (FMath::Abs(P.Y - 10) <= 1.2)
                return FMath::Lerp(Landscape->Height(1, 10) + .035f, Deck, float((P.X - 1) / 5));
        }
        if (FMath::Abs(P.Y - 114) <= 5 && State->Count(HillStage) >= 1)
        {
            if (P.X >= 6)
            {
                if (State->Count(HillStage) >= 3 && FVector2D::DistSquared(P, FVector2D(16, 114)) <= 1.805 * 1.805)
                    return Highland + .23f;
                return Highland;
            }
            if (FMath::Abs(P.Y - 114) <= 1.2)
            {
                const float Toe = FMath::Max(Landscape->Height(1, 112.8), Landscape->Height(1, 115.2)) + .025f;
                return FMath::Lerp(Toe, Highland, float((P.X - 1) / 5));
            }
        }
    }
    if (FVector2D::DistSquared(P, FVector2D(-88, 20)) < 1.21 * 1.21 && State->Has(FanFlag))
        return Landscape->Height(-88, 20) + .348f;
    return FMath::Max(-.14f, Landscape->Height(P.X, P.Y));
}

// Use the same footprints for the camera and walker. The follow arm can
// clear a low roof; the route solver always tests the walking surface.
bool FAstroNavigation::Structure(FVector2D P, double Height) const
{
    if (Inside(P, 12, 10, 7, 6))
    {
        for (const FAstroPart& Part : State->Buildings)
        {
            if (Part.Kind == TEXT("launch")) continue;
            const bool Lamp = Part.Kind.StartsWith(TEXT("lamp"));
            const double Half = Lamp || Part.Kind == TEXT("tower") ? 1 : 2;
            const double Width = Half + (Lamp ? -.41 : .28);
            if (!Inside(P, 6 + 2 * Part.X + Half, 5 + 2 * Part.Z + Half, Width, Width)) continue;
            if (Lamp) return Height < Deck + 1.24;
            if (Part.Kind == TEXT("tower")) return Height < Deck + 9.09;
            if (Part.Kind == TEXT("garden")) return Height < Deck + 2.55;
            if (Part.Kind == TEXT("cabin")) return Height < Deck + 3.36;
            return Height < Deck + (Part.Kind == TEXT("solar") ? 3.15 : 3.09);
        }
    }
    if (Inside(P, 116, -21.87, 5.26, 4.41)) return Height < Landscape->Height(116, -17) + 5.4;
    if (Inside(P, 4, 112.62, .82, .65)) return Height < Highland + 2.16;
    if (!Inside(P, 12, 114, 6.3, 5.3)) return false;
    const int32 Stage = State->Count(HillStage);
    if (Stage < 2) return false;
    if (Inside(P, 8.78, 110.9, 2.7, 2.04)) return Height < Highland + 3.23;
    if (Inside(P, 9.62, 116.97, 2.16, 1.58) && State->Count(CargoCount)) return Height < Highland + 1.75;
    return Stage >= 3 && Height < Highland + 5 && FVector2D::DistSquared(P, FVector2D(15.5, 110.58)) < 1.41 * 1.41;
}

bool FAstroNavigation::Blocked(FVector2D P, double Height, bool bCamera) const
{
    for (const FVector& Circle : Obstacles[Region(P.Y) * Regions + Region(P.X)])
    {
        if (bCamera && Circle.Z < 1) continue;
        const double Width = Circle.Z + (bCamera ? .21 : 0);
        if (FMath::Square(P.X - Circle.X) + FMath::Square(P.Y - Circle.Y) < Width * Width)
            return true;
    }
    if (Structure(P, Height)) return true;
    if (bCamera) return false;
    for (const auto& Station:ActiveStations)
        if (FVector2D::DistSquared(P,Station) < .73 * .73) return true;
    return false;
}

bool FAstroNavigation::Clear(FVector2D P) const
{
    if (FMath::Abs(P.X) > Barrier || FMath::Abs(P.Y) > Barrier) return false;
    const float Height = State->Grounded ? -1.f : Ground(P) + State->Altitude;
    return !Blocked(P, Height, false);
}

FVector2D FAstroNavigation::Recover(FVector2D P) const
{
    // Existing saves and a landing after a glide can be inside the footprint
    // of a newly installed building. Keep the nearest clear foothold.
    P.X = FMath::Clamp(P.X, -double(Barrier), double(Barrier));
    P.Y = FMath::Clamp(P.Y, -double(Barrier), double(Barrier));
    if (Clear(P)) return P;
    for (int32 Step = 1; Step <= 24; ++Step)
    {
        for (int32 Direction = 0; Direction < 16; ++Direction)
        {
            const double Angle = Direction * UE_DOUBLE_PI / 8;
            const FVector2D Q = P + FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * (.5 * Step);
            if (Clear(Q)) return Q;
        }
    }
    return FVector2D(0, 92);
}

float FAstroNavigation::CameraDistance(FVector Pivot, FVector Direction, float Desired) const
{
    auto Hits = [&](float Distance)
    {
        const FVector Camera = Pivot + Direction * Distance;
        const FVector2D P(Camera.Y, -Camera.X);
        return Camera.Z < Ground(P) + .25 || Blocked(P, Camera.Z, true);
    };
    const int32 Steps = FMath::Max(1, FMath::CeilToInt(Desired / .16f));
    for (int32 I = 1; I <= Steps; ++I)
    {
        float End = Desired * I / Steps;
        if (!Hits(End)) continue;
        float Start = Desired * (I - 1) / Steps;
        for (int32 Pass = 0; Pass < 5; ++Pass)
        {
            const float Middle = (Start + End) * .5f;
            if (Hits(Middle)) End = Middle;
            else Start = Middle;
        }
        return FMath::Min(Desired, FMath::Max(.15f, Start - .04f));
    }
    return Desired;
}

bool FAstroNavigation::LocalClear(FVector2D P) const
{
    if (State->Site != TEXT("tour"))
    {
        const double U = FMath::Abs(P.X), V = FMath::Abs(P.Y);
        if (U > 4.3 || V > 4.3 || U + V > 8) return false;
        if (P.Y < -2.83 && (U < 1.58 || U > 2.87)) return false;
        if (P.X < -3 && P.Y > -2.64 && P.Y < 1.64) return false;
        if (P.X > 3 && P.Y > -.92 && P.Y < 2.22) return false;
        return true;
    }
    if (FMath::Abs(P.X) > 11.5 || FMath::Abs(P.Y) > 11.5) return false;
    constexpr int32 Cos[] = {1, 0, -1, 0}, Sin[] = {0, 1, 0, -1};
    for (const FAstroPart& Piece : State->Pieces)
    {
        const double DX = P.X - (2 * Piece.X - 9), DZ = P.Y - (2 * Piece.Z - 9);
        if (FMath::Abs(DX) > 1.3 || FMath::Abs(DZ) > 1.3) continue;
        // Rotate the query into piece space, leaving the central doorway open.
        const int32 Turn = Piece.Turn & 3;
        const double X = Cos[Turn] * DX + Sin[Turn] * DZ;
        const double Z = Cos[Turn] * DZ - Sin[Turn] * DX;
        const FString& Kind = Piece.Kind;
        if ((Kind == TEXT("wall") || Kind == TEXT("window")) && LocalBox(X, Z + 1, 1, .08)) return false;
        if (Kind == TEXT("door") && LocalBox(FMath::Abs(X) - .825, Z + 1, .175, .08)) return false;
        if (Kind == TEXT("bed") && LocalBox(X, Z, .675, .89)) return false;
        if (Kind == TEXT("desk") && LocalBox(X, Z + .42, .8, .41)) return false;
        if (Kind == TEXT("planter") && LocalBox(X, Z, .775, .36)) return false;
        if (Kind == TEXT("lamp") && LocalBox(X, Z, .24, .24)) return false;
        if (Kind == TEXT("sofa") && LocalBox(X, Z + .25, .88, .45)) return false;
    }
    return true;
}

bool FAstroNavigation::Route(const FAstroPoint& Target, TArray<FVector2D>& Path)
{
    Path.Reset();
    const FVector2D Origin = State->Position;
    if (FMath::Abs(Origin.X) > Barrier || FMath::Abs(Origin.Y) > Barrier) return false;
    const double Radius = FMath::Max(.25, Target.Radius - (Target.Theme.IsEmpty() ? .6 : .32));
    const double ReachSq = FMath::Min(7., Radius * Radius);
    if (FVector2D::DistSquared(Origin, Target.Position) <= ReachSq)
    {
        Path.Add(Origin);
        return true;
    }

    // Each cell stores one byte: unseen, blocked, or one of eight links
    // pointing to its parent. Allocate search storage on first use only.
    constexpr int32 Directions[] = {1, -1, Side, -Side, Side + 1, Side - 1, 1 - Side, -1 - Side};
    Parents = Layout;
    // Refresh only the small footprints affected by quest progress.
    for (const auto& Station:ActiveStations)
    {
        const int32 X=FMath::RoundToInt32(Station.X), Z=FMath::RoundToInt32(Station.Y);
        for (int32 J=Z-2; J<=Z+2; ++J)
            for (int32 I=X-2; I<=X+2; ++I)
                if (FMath::Abs(I)<=Barrier && FMath::Abs(J)<=Barrier &&
                    FVector2D::DistSquared(FVector2D(I,J),Station)<1.53*1.53)
                    Parents[Cell(I,J)]=1;
    }
    Frontier.Reset();
    Frontier.Reserve(Layout.Num());
    const int32 Start = Cell(FMath::RoundToInt32(Origin.X), FMath::RoundToInt32(Origin.Y));
    Parents[Start] = 1;
    Frontier.Add(Start);
    for (int32 Head = 0; Head < Frontier.Num(); ++Head)
    {
        const int32 Here = Frontier[Head];
        const FVector2D P = PositionOf(Here);
        if (FVector2D::DistSquared(P, Target.Position) <= ReachSq)
        {
            for (int32 At = Here; At != Start; At -= Directions[Parents[At] - 2])
                Path.Add(PositionOf(At));
            if (Path.IsEmpty()) Path.Add(P);
            return true;
        }
        for (int32 I = 0; I < UE_ARRAY_COUNT(Directions); ++I)
        {
            const int32 Next = Here + Directions[I];
            if (Parents[Next]) continue;
            const FVector2D Q = PositionOf(Next);
            // Buildings can move after a save. Test the midpoint as well as
            // the destination to prevent clipping diagonal building corners.
            if (Inside(Q, 10, 10, 11, 8) || Inside(Q, 10, 114, 11, 8) ||
                Inside(Q, 116, -21, 8, 8))
            {
                if (Blocked(Q, -1, false) || Blocked((P + Q) * .5, -1, false)) continue;
            }
            if (Here == Start && (Blocked(Origin * .75 + Q * .25, -1, false)
                || Blocked((Origin + Q) * .5, -1, false))) continue;
            Parents[Next] = uint8(I + 2);
            Frontier.Add(Next);
        }
    }
    return false;
}
