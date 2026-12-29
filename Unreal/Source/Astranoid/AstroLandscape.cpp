#include "AstroLandscape.h"
#include "AstroWorld.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyLightComponent.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"

namespace AstroLandscape
{
namespace
{
constexpr double Turn = UE_DOUBLE_PI * 2.0;
constexpr double Edge = FAstroWorld::Extent;
constexpr int32 Cells = FAstroWorld::Cells;
constexpr double Pitch = FAstroWorld::Pitch;
const FVector Up = FVector::UpVector;

FLinearColor Paint(uint32 RGB)
{
    return FLinearColor::FromSRGBColor(FColor(uint8(RGB >> 16), uint8(RGB >> 8), uint8(RGB)));
}

FLinearColor Mix(FLinearColor A, FLinearColor B, float Weight)
{
    return A + (B - A) * FMath::Clamp(Weight, 0.f, 1.f);
}

FVector Horizontal(double Angle)
{
    return FVector(FMath::Cos(Angle), FMath::Sin(Angle), 0);
}

// Mesh vertices use Unreal axes in metres until they enter the component.
// Each tile has its own bounds, so it can be culled independently.
struct FSurface
{
    FProcMeshSection Section;

    int32 Vertex(const FVector& P, const FVector& Normal, const FLinearColor& Color)
    {
        const int32 Index = Section.ProcVertexBuffer.AddDefaulted();
        FProcMeshVertex& V = Section.ProcVertexBuffer[Index];
        V.Position = P * 100;
        V.Normal = Normal;
        V.UV0 = FVector2D(P.X, P.Y);
        V.Color = Color.ToFColor(false);
        const FVector Axis = FMath::Abs(Normal.X) < .95 ? FVector::ForwardVector : FVector::RightVector;
        V.Tangent = FProcMeshTangent((Axis - Normal * FVector::DotProduct(Axis, Normal)).GetSafeNormal(), false);
        Section.SectionLocalBox += V.Position;
        return Index;
    }

    void Triangle(int32 A, int32 B, int32 C)
    {
        Section.ProcIndexBuffer.Add(A);
        Section.ProcIndexBuffer.Add(B);
        Section.ProcIndexBuffer.Add(C);
    }

    // Connect two rows of a surface. The original walking grid splits
    // each cell on the NE-SW diagonal. Keep that split on sloping ground.
    void Cell(int32 A, int32 Stride)
    {
        Triangle(A, A + Stride, A + 1);
        Triangle(A + Stride, A + Stride + 1, A + 1);
    }

    void Finish(AActor* Owner, UMaterialInterface* Material, bool bShadow, float DrawDistance = 0)
    {
        if (Section.ProcIndexBuffer.IsEmpty()) return;
        UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(Owner);
        Mesh->SetupAttachment(Owner->GetRootComponent());
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetCastShadow(bShadow);
        if (DrawDistance > 0) Mesh->SetCullDistance(DrawDistance * 100);
        Section.bEnableCollision = false;
        Mesh->SetProcMeshSection(0, Section);
        Mesh->SetMaterial(0, Material);
        Mesh->RegisterComponent();
    }
};

FLinearColor SoilColor(double X, double Z, float Height, float Road, float Slope)
{
    static const FLinearColor Meadow = Paint(0x9da864);
    static const FLinearColor Moss = Paint(0x427864);
    static const FLinearColor Basalt = Paint(0x6a7686);
    static const FLinearColor Sand = Paint(0xd6b78e);
    static const FLinearColor WetSand = Paint(0x727c71);
    const float Noise = FMath::PerlinNoise2D(FVector2D(X, Z) * .102);
    const float Scrub = FMath::PerlinNoise2D(FVector2D(X, Z) * .418);
    const float Wear = FMath::SmoothStep(1.15f, 2.88f, Road + Scrub * .28f);
    FLinearColor Color = Mix(Meadow, Moss, .52f + Noise + Scrub * .28f);
    Color = Mix(Color, Basalt, FMath::SmoothStep(.18f, .42f, Slope));
    Color = Mix(Sand, Color, Wear * FMath::SmoothStep(.25f, .98f, Height));
    Color = Mix(WetSand, Color, FMath::SmoothStep(-.4f, .28f, Height));
    return Color * (.94f + Scrub * .18f - .13f * FMath::Exp(-12.f * FMath::Square(Road - .88f)));
}

void BuildTerrain(FAstroWorld& W)
{
    constexpr int32 Side = 40;
    static_assert(Cells % Side == 0);
    UMaterialInterface* Terrain = W.TerrainMaterial();
    UMaterialInterface* Water = W.WaterMaterial();
    const FLinearColor Deep = Paint(0x175b7c);
    const FLinearColor Shallow = Paint(0x70c4b5);
    for (int32 Row = 0; Row < Cells; Row += Side)
    {
        for (int32 Col = 0; Col < Cells; Col += Side)
        {
            FSurface Ground;
            Ground.Section.ProcVertexBuffer.Reserve((Side + 1) * (Side + 1));
            Ground.Section.ProcIndexBuffer.Reserve(Side * Side * 6);
            for (int32 J = 0; J <= Side; ++J)
            {
                const double Z = (Row + J) * Pitch - Edge;
                for (int32 I = 0; I <= Side; ++I)
                {
                    const double X = (Col + I) * Pitch - Edge;
                    const float H = W.Height(X, Z);
                    const FVector Normal = FVector(W.Height(X, Z + 1) - W.Height(X, Z - 1),
                        W.Height(X - 1, Z) - W.Height(X + 1, Z), 2).GetSafeNormal();
                    const int32 V = Ground.Vertex(FVector(-Z, X, H), Normal,
                        SoilColor(X, Z, H, W.Trail(X, Z), float(1 - Normal.Z)));
                    if (I && J) Ground.Cell(V - Side - 2, Side + 1);
                }
            }
            Ground.Finish(W.Owner, Terrain, true);

            // Reuse bed indices, omitting all dry quads. Stretch only the
            // submerged outer ring until it intersects the crater walls.
            FSurface Lake;
            TArray<int32> SurfaceIndex;
            SurfaceIndex.Init(INDEX_NONE, Ground.Section.ProcVertexBuffer.Num());
            auto SurfacePoint = [&](int32 Index)
            {
                int32& Stored = SurfaceIndex[Index];
                if (Stored == INDEX_NONE)
                {
                    FVector P = Ground.Section.ProcVertexBuffer[Index].Position * .01;
                    const float Depth = float(-P.Z);
                    P.Z = 0;
                    if (FMath::Abs(P.X) >= Edge - .01) P.X *= 2;
                    if (FMath::Abs(P.Y) >= Edge - .01) P.Y *= 2;
                    Stored = Lake.Vertex(P, Up, Mix(Shallow, Deep, FMath::SmoothStep(.03f, 1.15f, Depth)));
                }
                return Stored;
            };
            const auto& Indices = Ground.Section.ProcIndexBuffer;
            const auto& Bed = Ground.Section.ProcVertexBuffer;
            for (int32 I = 0; I < Indices.Num(); I += 3)
            {
                const int32 A = Indices[I], B = Indices[I + 1], C = Indices[I + 2];
                if (FMath::Min3(Bed[A].Position.Z, Bed[B].Position.Z, Bed[C].Position.Z) < 25)
                {
                    Lake.Triangle(SurfacePoint(A), SurfacePoint(B), SurfacePoint(C));
                }
            }
            Lake.Finish(W.Owner, Water, false);
        }
    }
}

// Planting zones exclude the build decks, their access ramps, and main routes.
bool Plantable(const FAstroWorld& W, double X, double Z, float Margin)
{
    if (X > 1 - Margin && X < 18 + Margin && Z > 109 - Margin && Z < 119 + Margin) return false;
    if (X > 110 - Margin && X < 122 + Margin && Z > -27 - Margin && Z < -15 + Margin) return false;
    if (X > 1 - Margin && X < 18 + Margin && Z > 5 - Margin && Z < 15 + Margin) return false;
    return W.Height(X, Z) > .48f && W.Trail(X, Z) > 1.85f + Margin && W.Clear(X, Z, Margin);
}

void Branch(FSurface& Grove, const FVector& Start, const FVector& End, float Radius)
{
    static const FLinearColor Bark = Paint(0x624337);
    const FVector Axis = (End - Start).GetSafeNormal();
    const FVector Left = FVector::CrossProduct(Axis, FVector::RightVector).GetSafeNormal();
    const FVector Across = FVector::CrossProduct(Axis, Left);
    constexpr int32 Sides = 7;
    for (int32 Row = 0; Row < 2; ++Row)
    {
        for (int32 I = 0; I <= Sides; ++I)
        {
            const double Angle = I * Turn / Sides;
            const FVector Normal = Left * FMath::Cos(Angle) + Across * FMath::Sin(Angle);
            const FVector P = Row ? End + Normal * (.32f * Radius) : Start + Normal * Radius;
            const int32 V = Grove.Vertex(P, Normal, Bark * (I % 2 ? .7f : 1.2f));
            if (Row && I) Grove.Cell(V - Sides - 2, Sides + 1);
        }
    }
}

void Foliage(FSurface& Grove, const FVector& Center, float Size, FLinearColor Shade, FRandomStream& Rng)
{
    constexpr int32 Sides = 11;
    static const FLinearColor Sunlit = Paint(0xffdda2);
    const float Phase = Rng.FRand() * 6.28f;
    for (int32 Row = 0; Row <= 4; ++Row)
    {
        const float Latitude = (Row - 2) * .785398f;
        for (int32 I = 0; I <= Sides; ++I)
        {
            const double Angle = I * Turn / Sides + Row * .23 + Phase;
            const FVector Normal = Horizontal(Angle) * FMath::Cos(Latitude) + Up * FMath::Sin(Latitude);
            const float Lobe = 1.f + .19f * float(FMath::Sin(Angle * 5 + Phase + Row));
            FVector Offset = Normal * Size * Lobe;
            Offset.Z *= .7;
            const float Speckle = Rng.FRand() * .28f;
            const FLinearColor Color = Mix(Shade, Sunlit, Row * .065f) * (.43f + Row * .15f + Speckle);
            const int32 V = Grove.Vertex(Center + Offset, Normal, Color);
            if (I && Row) Grove.Cell(V - Sides - 2, Sides + 1);
        }
    }
}

void BuildGroves(FAstroWorld& W)
{
    FRandomStream Rng(3461);
    const FLinearColor Cultivars[] = {Paint(0x619543), Paint(0xc75565), Paint(0x31786d)};
    FSurface Grove;
    auto PlantTree = [&](double X, double Z, float Size, int32 Species)
    {
        const float Radius = .32f * Size + .28f;
        if (!Plantable(W, X, Z, Radius)) return;
        W.Trees.Add(FVector(X, Z, Radius));
        const FVector Foot(-Z, X, W.Height(X, Z));
        const FVector Fork = Foot + FVector(.13, -.25, 2.4) * Size;
        Branch(Grove, Foot - Up * .38, Fork + Up * Size, .39f * Size);
        const float Phase = Rng.FRand() * 6.28f;
        for (int32 I = 0; I < 5; ++I)
        {
            const FVector Spread = Horizontal(Phase + I * Turn / 5);
            const FVector Tip = Fork + (Spread * Rng.FRandRange(1.2f, 2.2f) + Up * (1.4 + I * .35)) * Size;
            Branch(Grove, Fork - Up * (.3 * Size), Tip, .18f * Size);
            Foliage(Grove, Tip, Size * Rng.FRandRange(1.25f, 1.86f), Cultivars[Species], Rng);
        }
        Foliage(Grove, Fork + Up * (3.2 * Size), Size * 1.83f, Cultivars[Species], Rng);
    };
    PlantTree(-8.6, 82, 1.33f, 1);
    PlantTree(15.2, 78, .87f, 0);
    PlantTree(-16, 69, .87f, 0);
    PlantTree(9, 97, 1.5f, 0);
    for (int32 I = 0; I < 150; ++I)
    {
        const double X = Rng.FRandRange(-144, 144);
        const double Z = Rng.FRandRange(-144, 144);
        if (FMath::Abs(X) < 19 && Z > 40) continue;
        const float Size = Rng.FRandRange(.72f, 1.32f);
        if (Plantable(W, X, Z, Size * 2.3f)) PlantTree(X, Z, Size, Rng.RandRange(0, 2));
    }
    Grove.Finish(W.Owner, W.VertexMaterial(), true);
}

void BuildMeadows(FAstroWorld& W)
{
    FRandomStream Rng(637);
    const FLinearColor Root = Paint(0x41623e), Gold = Paint(0xddd573), Leaf = Paint(0x83b458);
    const FLinearColor Flowers[] = {Paint(0xffac39), Paint(0xffe6d9), Paint(0xf5758f)};
    UMaterialInterface* Grass = W.VertexMaterial();
    for (int32 Row = -4; Row < 4; ++Row)
    {
        for (int32 Col = -4; Col < 4; ++Col)
        {
            FSurface Patch;
            for (int32 Candidate = 0; Candidate < 270; ++Candidate)
            {
                const double X = (Col + Rng.FRand()) * 39;
                const double Z = (Row + Rng.FRand()) * 39;
                if (!Plantable(W, X, Z, .1f)) continue;
                const float Group = FMath::PerlinNoise2D(FVector2D(X, Z) * .25);
                if (Group < 0 && W.Trail(X, Z) > 4) continue;
                const FVector Base(-Z, X, W.Height(X, Z) - .03f);
                const FLinearColor Tip = Mix(Leaf, Gold, Group + .22f);
                for (int32 I = 0; I < 5; ++I)
                {
                    const FVector Dir = Horizontal(I * 2.4 + Group * 4);
                    const FVector Side(-Dir.Y, Dir.X, 0);
                    const FVector Foot = Base + Dir * (I * .04);
                    const FVector Apex = Foot + Dir * .17 + Up * Rng.FRandRange(.15f, .42f);
                    const FVector Normal = (Dir + Up).GetSafeNormal();
                    const int32 V = Patch.Vertex(Foot - Side * .045, Normal, Root);
                    Patch.Vertex(Foot + Side * .045, Normal, Root);
                    Patch.Vertex(Apex, Normal, Tip);
                    Patch.Triangle(V, V + 2, V + 1);
                }
                if (Rng.FRand() > .15f) continue;
                const FVector Bloom = Base + Up * .44;
                const int32 Stem = Patch.Vertex(Base - FVector(0, .016, 0), Up, Root);
                Patch.Vertex(Base + FVector(0, .016, 0), Up, Root);
                Patch.Vertex(Bloom, Up, Tip);
                Patch.Triangle(Stem, Stem + 2, Stem + 1);
                const FLinearColor Petal = Flowers[Rng.RandRange(0, 2)];
                const int32 Center = Patch.Vertex(Bloom, Up, Gold);
                for (int32 I = 0; I <= 10; ++I)
                {
                    const FVector Offset = Horizontal(I * Turn / 10) * (I % 2 ? .105 : .04);
                    const int32 V = Patch.Vertex(Bloom + Offset + Up * .045, Up, Petal);
                    if (I) Patch.Triangle(Center, V, V - 1);
                }
            }
            Patch.Finish(W.Owner, Grass, false, 82);
        }
    }
}

// Strata are displaced in polar space so both ends of the mountain wall
// meet at the same sample. A saddle frames the projected planet from spawn.
FVector RidgePoint(double Angle, double Row, double Radius)
{
    const FVector Dir = Horizontal(Angle);
    const double Fold = .11 * FMath::Sin(Angle * 7) + .05 * FMath::Cos(Angle * 11 + Radius);
    const double Crest = 1 - FMath::Abs(Row - .68) * 1.47;
    const double Peaks = .55 + .22 * FMath::Sin(Angle * 13 + Radius)
        + .17 * FMath::Sin(Angle * 23 + Row) + .10 * FMath::Sin(Angle * 47 + Row * 1.3);
    const double Saddle = 1 - .58 * FMath::SmoothStep(.84, .99, Dir.X);
    const double Stone = FMath::PerlinNoise2D(FVector2D(Dir.X, Dir.Y) * 86 + FVector2D(Row * 3, Row * 5));
    const double H = Radius * (.235 * Peaks * Saddle * Crest + .028 * Stone * Row) - 6;
    return Dir * (Radius * (.77 + Row * .57 + Fold * .34 + Stone * .013)) + Up * H;
}

void BuildRim(FAstroWorld& W)
{
    constexpr int32 Segments = 640, Rows = 15;
    const FLinearColor Slate = Paint(0x526581), Silver = Paint(0x9daec0), Ice = Paint(0xe2eff4);
    for (const double Radius : {340., 810.})
    {
        FSurface Crater;
        for (int32 J = 0; J <= Rows; ++J)
        {
            const double Row = double(J) / Rows;
            for (int32 I = 0; I <= Segments; ++I)
            {
                const double Angle = Turn * (I % Segments) / Segments;
                const FVector P = RidgePoint(Angle, Row, Radius);
                const FVector Along = RidgePoint(Angle + .005, Row, Radius) - RidgePoint(Angle - .005, Row, Radius);
                const FVector Slope = RidgePoint(Angle, Row + .03, Radius) - RidgePoint(Angle, Row - .03, Radius);
                const FVector N = FVector::CrossProduct(Slope, Along).GetSafeNormal();
                const float Strata = float(.45 + .16 * FMath::Sin(P.Z * .77 + P.X * .21) + N.Z * .23);
                const float Snow = FMath::SmoothStep(.066f, .139f, float(P.Z / Radius + .05 * N.Z));
                const int32 V = Crater.Vertex(P, N, Mix(Mix(Slate, Silver, Strata), Ice, Snow));
                // Radial rows progress outward. Reverse the angular order for up-facing triangles.
                if (I && J)
                {
                    const int32 A = V - Segments - 2;
                    Crater.Triangle(A, A + 1, V - 1);
                    Crater.Triangle(A + 1, V, V - 1);
                }
            }
        }
        Crater.Finish(W.Owner, W.TerrainMaterial(), false);
    }
}

void BuildTransitRing(FAstroWorld& W)
{
    const FLinearColor Steel = Paint(0x354d66), Shell = Paint(0xa6b9c7);
    const FLinearColor Blue = Paint(0x5fe1fd), Amber = Paint(0xffb05f);
    constexpr int32 Spans = 96;
    constexpr double Radius = 259.0;
    const double Width = 2 * Radius * FMath::Tan(UE_DOUBLE_PI / Spans);
    for (int32 I = 0; I < Spans; ++I)
    {
        const double Angle = I * Turn / Spans;
        const FRotator Align(0, FMath::RadiansToDegrees(Angle), 0);
        const FVector Track = Horizontal(Angle) * Radius + Up * 32;
        W.Add(TEXT("Cube"), Track, FVector(4, Width + .1, 2.4), Steel, Align, .58f, .37f);
        W.Add(TEXT("Cube"), Track + Up * 1.54, FVector(4.8, Width + .25, .72), Shell, Align, .4f);
        W.Add(TEXT("Cube"), Track - Horizontal(Angle) * 2.04, FVector(.13, Width * .85, .23), Blue, Align, 0, .45f, 2);
        if (I % 3 != 0) continue;
        W.Add(TEXT("Cylinder"), Track - Up * 19, FVector(3.5, 3.5, 37), Steel, Align, .6f);
        W.Add(TEXT("Cylinder"), Track - Up * 3, FVector(6.2, 6.2, 3.7), Shell, Align, .4f);
        W.Add(TEXT("Cylinder"), Track - Up * 5, FVector(5.8, 5.8, .5), Amber, Align, 0, .45f, 2);
    }

    // A remote cable terminus with two segmented docking collars.
    const FVector Anchor(345, -204, 0);
    W.Add(TEXT("Cylinder"), Anchor + Up * 77, FVector(14, 14, 160), Steel, FRotator::ZeroRotator, .55f);
    W.Add(TEXT("Cylinder"), Anchor + Up * 440, FVector(1.7, 1.7, 600), Shell, FRotator::ZeroRotator, .45f);
    for (int32 I = 0; I < 24; ++I)
    {
        const double Angle = I * Turn / 24;
        const FVector Dir = Horizontal(Angle);
        const FRotator Align(0, I * 15, 0);
        for (const double H : {78., 102.})
        {
            const double R = H < 90 ? 35 : 24;
            const FVector Center = Anchor + Dir * R + Up * H;
            W.Add(TEXT("Cube"), Center, FVector(5, R * .267, 5), Shell, Align, .48f);
            W.Add(TEXT("Cube"), Center + Dir * 2.55, FVector(.2, R * .20, 1.4), Blue, Align, 0, .45f, 2);
            if (I % 3 == 0)
                W.Add(TEXT("Cube"), Center - Dir * (.5 * R), FVector(R, 3, 2), Steel, Align, .58f, .37f);
        }
    }
}

void BuildSky(FAstroWorld& W, UMaterialInterface* Projection)
{
    const FLinearColor Horizon = Paint(0xffdec8), Air = Paint(0x4c99eb), Zenith = Paint(0x091943);
    const FVector Key = FVector(-.35, -.82, .74).GetSafeNormal();
    constexpr int32 Columns = 152;
    FSurface Dome;
    for (int32 J = 0; J <= 56; ++J)
    {
        const double Latitude = -.25 + (UE_HALF_PI + .25) * J / 56;
        for (int32 I = 0; I <= Columns; ++I)
        {
            const FVector Ray = Horizontal(I * Turn / Columns) * FMath::Cos(Latitude) + Up * FMath::Sin(Latitude);
            FLinearColor Sky = Mix(Horizon, Air, FMath::SmoothStep(-.025f, .19f, float(Ray.Z)));
            Sky = Mix(Sky, Zenith, FMath::SmoothStep(.11f, .55f, float(Ray.Z)));
            const float Glare = FMath::Pow(FMath::Max(0.f, float(FVector::DotProduct(Ray, Key))), 54.f);
            const float Noise = FMath::PerlinNoise3D(Ray * FVector(8, 8, 28));
            const float Cloud = FMath::SmoothStep(.12f, .55f, Noise) * (.66f - float(Ray.Z));
            Sky = Mix(Sky, Horizon, Glare + Cloud);
            const int32 V = Dome.Vertex(Ray * 9200, -Ray, Sky);
            if (I && J) Dome.Cell(V - Columns - 2, Columns + 1);
        }
    }

    FRandomStream Rng(4091);
    for (int32 I = 0; I < 1800; ++I)
    {
        const FVector Ray = Rng.VRand();
        if (Ray.Z < .18) continue;
        const FVector P = Ray * 8500;
        const FVector Right = FVector::CrossProduct(Up, Ray).GetSafeNormal();
        const FVector North = FVector::CrossProduct(Ray, Right);
        const float Size = 3 + 10 * FMath::Pow(Rng.FRand(), 6.f);
        const FLinearColor White = Mix(Air, FLinearColor::White, Rng.FRand());
        const int32 A = Dome.Vertex(P - Right * Size, -Ray, White);
        Dome.Vertex(P + North * Size, -Ray, White);
        Dome.Vertex(P - North * Size, -Ray, White);
        Dome.Vertex(P + Right * Size, -Ray, White);
        Dome.Cell(A, 2);
    }
    Dome.Finish(W.Owner, Projection, false);
}

void BuildPlanet(FAstroWorld& W, UMaterialInterface* Projection)
{
    // The gas giant and rings are independent surfaces, so the planet
    // naturally occludes the far arcs when viewed from the highland.
    const FVector Direction = FVector(1, .36, .236).GetSafeNormal();
    const FVector Center = Direction * 4700;
    const FVector Pole = FVector(-.28, -.32, .91).GetSafeNormal();
    const FVector East = FVector::CrossProduct(Pole, Direction).GetSafeNormal();
    const FVector North = FVector::CrossProduct(Pole, East);
    const FVector Key = FVector(-.32, -.85, .42).GetSafeNormal();
    const FLinearColor Sea = Paint(0x1959ab), Ice = Paint(0xb8ecff), Shadow = Paint(0x233e89);
    constexpr int32 Spokes = 152;
    constexpr double Radius = 738;
    FSurface Planet;
    for (int32 J = 0; J <= 94; ++J)
    {
        const double Latitude = UE_DOUBLE_PI * (double(J) / 94 - .5);
        for (int32 I = 0; I <= Spokes; ++I)
        {
            const double A = I * Turn / Spokes;
            const FVector Rim = East * FMath::Cos(A) + North * FMath::Sin(A);
            const FVector Normal = Rim * FMath::Cos(Latitude) + Pole * FMath::Sin(Latitude);
            const float Weather = FMath::PerlinNoise3D(Normal * 7) + FMath::PerlinNoise3D(Normal * 25) * .32f;
            const float Belts = float(.5 + .5 * FMath::Sin(Latitude * 44 + Weather * 2.4));
            const FLinearColor Clouds = Mix(Sea, Ice, .33f * Belts + FMath::SmoothStep(.07f, .6f, Weather));
            const float Light = FMath::SmoothStep(-.26f, .66f, float(FVector::DotProduct(Normal, Key)));
            const float Limb = 1 - FMath::SmoothStep(.09f, .42f, float(-FVector::DotProduct(Normal, Direction)));
            const FLinearColor Color = Mix(Mix(Shadow, Clouds, Light), Ice, Limb * (.26f + Light * .74f));
            const int32 V = Planet.Vertex(Center + Normal * Radius, Normal, Color);
            if (I && J) Planet.Cell(V - Spokes - 2, Spokes + 1);
        }
    }
    const double Bands[][2] = {{1.22, 1.24}, {1.32, 1.39}, {1.42, 1.44}, {1.55, 1.67}, {1.71, 1.73}, {1.83, 1.84}};
    for (const auto& Band : Bands)
    {
        for (int32 J = 0; J < 2; ++J)
        {
            for (int32 I = 0; I <= Spokes; ++I)
            {
                const double A = I * Turn / Spokes;
                const FVector Ray = East * FMath::Cos(A) + North * FMath::Sin(A);
                const float Lit = FMath::SmoothStep(-.87f, -.65f, float(FVector::DotProduct(Ray, Key)));
                const int32 V = Planet.Vertex(Center + Ray * (Band[J] * Radius), Pole,
                    Mix(Shadow, Ice, Lit * (J ? .93f : .38f)));
                if (I && J) Planet.Cell(V - Spokes - 2, Spokes + 1);
            }
        }
    }
    Planet.Finish(W.Owner, Projection, false);
}

void BuildMinerals(FAstroWorld& W)
{
    FRandomStream Rng(401);
    const FLinearColor Blue = Paint(0x3787cb), Ice = Paint(0x98ffe1), Slate = Paint(0x536985);
    FSurface Basin;
    auto Outcrop = [&](double X, double Z, float Size, bool bQuartz)
    {
        if (!Plantable(W, X, Z, Size * .55f)) return;
        for (int32 I = 0; I < 5; ++I)
        {
            const FVector Dir = Horizontal(I * 2.4);
            const float Height = I == 0 ? Size : Size * Rng.FRandRange(.28f, .75f);
            const double PX = X + Dir.Y * I * Size * .17;
            const double PZ = Z - Dir.X * I * Size * .17;
            const FVector Base(-PZ, PX, W.Height(PX, PZ) - .18 * Height);
            const FVector Axis = (Up + Dir * (I * .097)).GetSafeNormal();
            const float Width = Height * (bQuartz ? .19f : .95f);
            const FLinearColor Stone = bQuartz ? Blue : Slate;
            const FLinearColor Peak = bQuartz ? Ice : Paint(0x9ba0a4);
            const int32 Top = Basin.Vertex(Base + Axis * Height, Axis, Peak);
            for (int32 Side = 0; Side <= 6; ++Side)
            {
                const FVector Face = Horizontal(Side * Turn / 6);
                const int32 V = Basin.Vertex(Base + Face * Width, Face, Stone * .46f);
                Basin.Vertex(Base + Face * (Width * .79f) + Axis * (Height * .72f),
                    (Face + Up * .6).GetSafeNormal(), Mix(Stone, Peak, Side % 2 ? .39f : .75f));
                if (Side == 0) continue;
                Basin.Triangle(V - 2, V - 1, V);
                Basin.Triangle(V, V - 1, V + 1);
                Basin.Triangle(V - 1, Top, V + 1);
            }
        }
    };
    Outcrop(4.6, 88, 1.44f, true);
    Outcrop(-5.2, 86, .97f, true);
    for (int32 I = 0; I < 238; ++I)
    {
        const double X = Rng.FRandRange(-151, 151);
        const double Z = Rng.FRandRange(-151, 151);
        Outcrop(X, Z, Rng.FRandRange(.18f, 1.07f), I % 3 == 0);
    }
    Basin.Finish(W.Owner, W.VertexMaterial(), true);
}

template <typename T>
T* LightComponent(AActor* Owner)
{
    T* Component = NewObject<T>(Owner);
    Component->SetupAttachment(Owner->GetRootComponent());
    Component->SetMobility(EComponentMobility::Movable);
    return Component;
}

void BuildLighting(FAstroWorld& W)
{
    UDirectionalLightComponent* Sun = LightComponent<UDirectionalLightComponent>(W.Owner);
    Sun->SetRelativeRotation(FVector(.35, .82, -.74).Rotation());
    Sun->SetDynamicShadowDistanceMovableLight(12500);
    Sun->SetDynamicShadowCascades(3);
    Sun->SetLightSourceAngle(1.15f);
    Sun->RegisterComponent();
    W.Sky.Sun = Sun;

    UExponentialHeightFogComponent* Haze = LightComponent<UExponentialHeightFogComponent>(W.Owner);
    Haze->SetFogDensity(.018f);
    Haze->SetFogHeightFalloff(.115f);
    Haze->SetFogMaxOpacity(.74f);
    Haze->SetStartDistance(1250);
    Haze->SetFogCutoffDistance(175000);
    Haze->RegisterComponent();
    W.Sky.Haze = Haze;

    // A single capture supplies indirect light and reflections. Subsequent
    // shifts adjust the fill tint without recapturing the world per frame.
    USkyLightComponent* Fill = LightComponent<USkyLightComponent>(W.Owner);
    Fill->RegisterComponent();
    W.Sky.Fill = Fill;
}
} // namespace

void Build(FAstroWorld& W)
{
    W.Sky = FAstroLandscapeState();
    W.Trees.Reset();
    BuildTerrain(W);
    BuildGroves(W);
    BuildMinerals(W);
    BuildMeadows(W);
    BuildRim(W);
    BuildTransitRing(W);
    W.FlushInstances();
    UMaterialInstanceDynamic* Projection = UMaterialInstanceDynamic::Create(W.UnlitVertexMaterial(), W.Owner);
    W.Sky.Projection = Projection;
    BuildSky(W, Projection);
    BuildPlanet(W, Projection);
    BuildLighting(W);
    Update(W, 0);
}

void Update(FAstroWorld& W, double Seconds)
{
    auto& Sky = W.Sky;
    if (!Sky.Sun.IsValid() || !Sky.Haze.IsValid() || !Sky.Fill.IsValid()) return;
    struct FShift
    {
        float Lux, Ambient;
        FLinearColor Sun, Tint, Haze;
    };
    static const FShift Shifts[] = {
        {7.5f, 1.08f, Paint(0xffdebb), {1.6f, 1.42f, 1.36f}, Paint(0xe0d9eb)},
        {9.0f, 1.18f, Paint(0xffeed1), {1.65f, 1.75f, 1.85f}, Paint(0xb7dffc)},
        {5.2f, .92f, Paint(0xffb378), {1.65f, .85f, .69f}, Paint(0xe4a6a1)},
        {1.6f, .44f, Paint(0xb1d3ff), {.09f, .14f, .34f}, Paint(0x354369)}
    };
    const float Clock = float(FMath::Fmod(FMath::Max(Seconds, 0.), 960.));
    const int32 Phase = FMath::Min(3, int32(Clock / 240));
    const float Fade = FMath::SmoothStep(210.f, 240.f, Clock - Phase * 240);
    if (Sky.LastPhase == Phase + Fade) return;
    Sky.LastPhase = Phase + Fade;
    const FShift& A = Shifts[Phase];
    const FShift& B = Shifts[(Phase + 1) % 4];
    const FLinearColor Tint = Mix(A.Tint, B.Tint, Fade);
    Sky.Sun->SetIntensity(FMath::Lerp(A.Lux, B.Lux, Fade));
    Sky.Sun->SetLightColor(Mix(A.Sun, B.Sun, Fade));
    Sky.Fill->SetIntensity(FMath::Lerp(A.Ambient, B.Ambient, Fade));
    Sky.Fill->SetLightColor(Mix(FLinearColor::White, Tint, .4f));
    Sky.Haze->SetFogInscatteringColor(Mix(A.Haze, B.Haze, Fade));
    if (Sky.Projection.IsValid()) Sky.Projection->SetVectorParameterValue(TEXT("SkyTint"), Tint);
}
} // namespace AstroLandscape
