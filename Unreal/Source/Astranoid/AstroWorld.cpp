#include "AstroWorld.h"
#include "AstroSession.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "HAL/FileManager.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UObject/Package.h"

namespace
{
constexpr int32 GridSide = 22;
constexpr double TileSize = 16.;

int32 Tile(double Coord)
{
    return FMath::Clamp(FMath::FloorToInt32(Coord / TileSize) + GridSide / 2, 0, GridSide - 1);
}

bool ReadFloats(const FString& Path, int32 Count, TArray<float>& Target)
{
    TUniquePtr<FArchive> File(IFileManager::Get().CreateFileReader(*Path));
    const int64 Bytes = int64(Count) * sizeof(float);
    if (!File || File->TotalSize() != Bytes) return false;
    Target.SetNumUninitialized(Count);
    File->Serialize(Target.GetData(), Bytes);
    if (File->IsError()) return false;
    for (const float Value : Target)
        if (!FMath::IsFinite(Value)) return false;
    return true;
}

bool ReadMap(const FString& Path, TArray<FAstroPoint>& Points, TArray<TArray<FString>>& Outfits)
{
    FString Source;
    TSharedPtr<FJsonObject> Map;
    const TArray<TSharedPtr<FJsonValue>>* Records;
    const TArray<TSharedPtr<FJsonValue>>* Suits;
    if (!FFileHelper::LoadFileToString(Source, *Path)
        || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Source), Map)
        || !Map.IsValid() || !Map->TryGetArrayField(TEXT("points"), Records)
        || !Map->TryGetArrayField(TEXT("outfits"), Suits)
        || Records->IsEmpty() || Suits->Num() != 3) return false;

    Points.Reserve(Records->Num());
    for (const auto& Entry : *Records)
    {
        const TSharedPtr<FJsonObject>* Object;
        if (!Entry.IsValid() || !Entry->TryGetObject(Object) || !Object->IsValid()) return false;
        const FJsonObject& Row = *Object->Get();
        FAstroPoint& Point = Points.AddDefaulted_GetRef();
        if (!Row.TryGetStringField(TEXT("id"), Point.Id)
            || !Row.TryGetStringField(TEXT("zone"), Point.Zone)
            || !Row.TryGetStringField(TEXT("kind"), Point.Kind)
            || !Row.TryGetStringField(TEXT("model"), Point.Model)
            || !Row.TryGetStringField(TEXT("label"), Point.Label)
            || !Row.TryGetNumberField(TEXT("x"), Point.Position.X)
            || !Row.TryGetNumberField(TEXT("z"), Point.Position.Y)
            || !Row.TryGetNumberField(TEXT("radius"), Point.Radius)
            || Point.Id.IsEmpty() || Point.Radius <= 0 || Point.Position.ContainsNaN()) return false;
        Row.TryGetStringField(TEXT("theme"), Point.Theme);
        Row.TryGetNumberField(TEXT("rotation"), Point.Rotation);
        Row.TryGetNumberField(TEXT("scale"), Point.Scale);
        if (Point.Scale <= 0 || !FMath::IsFinite(Point.Scale) || !FMath::IsFinite(Point.Rotation)) return false;
    }
    for (const auto& Suit : *Suits)
    {
        const TArray<TSharedPtr<FJsonValue>>* Parts;
        if (!Suit.IsValid() || !Suit->TryGetArray(Parts) || Parts->Num() != 22) return false;
        TArray<FString>& Joints = Outfits.AddDefaulted_GetRef();
        Joints.Reserve(Parts->Num());
        for (const auto& Part : *Parts)
            if (!Part.IsValid() || !Part->TryGetString(Joints.AddDefaulted_GetRef())) return false;
    }
    return true;
}
}

bool FAstroWorld::Load(FAstroSession& Session)
{
    const FString Directory = FPaths::ProjectContentDir() / TEXT("World");
    TArray<FAstroPoint> Points;
    TArray<TArray<FString>> Suits;
    TArray<float> Samples, Clips;
    if (!ReadMap(Directory / TEXT("Map.json"), Points, Suits)
        || !ReadFloats(Directory / TEXT("Ground.bin"), (Cells + 1) * (Cells + 1) * 2, Samples)
        || !ReadFloats(Directory / TEXT("Poses.bin"), 5 * 32 * 22 * 10, Clips))
    {
        UE_LOG(LogTemp, Error, TEXT("Missing or invalid Astranoid data in %s"), *Directory);
        return false;
    }
    if (!VertexMaterial() || !UnlitVertexMaterial() || !TerrainMaterial() || !WaterMaterial()
        || !AssetMaterial(TEXT("M_Surface")) || !AssetMaterial(TEXT("M_Model"))) return false;

    Session.Points = MoveTemp(Points);
    Outfits = MoveTemp(Suits);
    Poses = MoveTemp(Clips);
    Ground = MoveTemp(Samples);
    PlantingMask.Reset();
    PlantingMask.SetNum(GridSide * GridSide);

    // Gate records are emitted in course order. Clear the space between
    // consecutive gates too, so a sprint never runs through a tree trunk.
    const FAstroPoint* Previous = nullptr;
    for (const FAstroPoint& Point : Session.Points)
    {
        Mask(Point.Position, Point.Radius);
        if (Point.Kind != TEXT("signal") || Point.Model != TEXT("gate")) continue;
        if (Previous && Previous->Zone == Point.Zone)
        {
            const FVector2D Delta = Point.Position - Previous->Position;
            const int32 Steps = FMath::CeilToInt32(Delta.Size());
            for (int32 I = 1; I < Steps; ++I)
                Mask(Previous->Position + Delta * (double(I) / Steps), Point.Radius);
        }
        Previous = &Point;
    }
    return true;
}

void FAstroWorld::Mask(const FVector2D& Center, float Radius)
{
    const int32 Right = Tile(Center.X + Radius), Bottom = Tile(Center.Y + Radius);
    for (int32 J = Tile(Center.Y - Radius); J <= Bottom; ++J)
        for (int32 I = Tile(Center.X - Radius); I <= Right; ++I)
            PlantingMask[J * GridSide + I].Emplace(Center.X, Center.Y, Radius);
}

bool FAstroWorld::Clear(double X, double Z, float Margin) const
{
    const int32 Right = Tile(X + Margin), Bottom = Tile(Z + Margin);
    for (int32 J = Tile(Z - Margin); J <= Bottom; ++J)
    {
        for (int32 I = Tile(X - Margin); I <= Right; ++I)
        {
            for (const FVector& Place : PlantingMask[J * GridSide + I])
            {
                if (FMath::Square(X - Place.X) + FMath::Square(Z - Place.Y)
                    < FMath::Square(Place.Z + Margin)) return false;
            }
        }
    }
    return true;
}

float FAstroWorld::Sample(double X, double Z, int32 Channel) const
{
    const double U = FMath::Clamp((X + Extent) / Pitch, 0., double(Cells));
    const double V = FMath::Clamp((Z + Extent) / Pitch, 0., double(Cells));
    const int32 Col = FMath::Min(int32(U), Cells - 1), Row = FMath::Min(int32(V), Cells - 1);
    const int32 A = 2 * (Row * (Cells + 1) + Col) + Channel;
    const int32 B = A + 2 * (Cells + 1);
    const float S = float(U - Col), T = float(V - Row);
    if (S + T < 1)
        return Ground[A] * (1 - S - T) + Ground[A + 2] * S + Ground[B] * T;
    return Ground[B + 2] * (S + T - 1) + Ground[A + 2] * (1 - T) + Ground[B] * (1 - S);
}

UStaticMesh* FAstroWorld::Mesh(const FString& Name)
{
    if (const auto* Found = Meshes.Find(Name)) return Found->Get();
    const bool Basic = Name == TEXT("Cube") || Name == TEXT("Sphere") || Name == TEXT("Cylinder")
        || Name == TEXT("Plane") || Name == TEXT("Cone");
    const FString Directory = Basic ? TEXT("/Engine/BasicShapes/") : TEXT("/Game/Astro/");
    const FString Path = Directory + Name + TEXT(".") + Name;
    UStaticMesh* Result = LoadObject<UStaticMesh>(nullptr, *Path);
    Meshes.Emplace(Name, TStrongObjectPtr<UStaticMesh>(Result));
    return Result;
}

UMaterialInterface* FAstroWorld::AssetMaterial(const FString& Name)
{
    if (const auto* Found = Materials.Find(Name)) return Found->Get();
    const FString Path = TEXT("/Game/Astro/") + Name + TEXT(".") + Name;
    UMaterialInterface* Result = LoadObject<UMaterialInterface>(nullptr, *Path);
    Materials.Emplace(Name, TStrongObjectPtr<UMaterialInterface>(Result));
    return Result;
}

UMaterialInterface* FAstroWorld::Material(FLinearColor Tint, float Metal, float Rough, float Glow)
{
    for (const FFinish& Finish : Finishes)
    {
        if (Finish.Tint == Tint && Finish.Metal == Metal && Finish.Rough == Rough && Finish.Glow == Glow)
            return Finish.Material.Get();
    }
    UMaterialInstanceDynamic* Instance = UMaterialInstanceDynamic::Create(AssetMaterial(TEXT("M_Surface")), GetTransientPackage());
    Instance->SetVectorParameterValue(TEXT("Tint"), Tint);
    Instance->SetScalarParameterValue(TEXT("Metal"), Metal);
    Instance->SetScalarParameterValue(TEXT("Rough"), Rough);
    Instance->SetScalarParameterValue(TEXT("Glow"), Glow);
    Finishes.Add(FFinish{Tint, Metal, Rough, Glow, TStrongObjectPtr<UMaterialInterface>(Instance)});
    return Instance;
}

void FAstroWorld::Queue(UStaticMesh* Geometry, UMaterialInterface* Surface, const FTransform& Transform)
{
    if (!Geometry) return;
    for (FBatch& Batch : Batches)
    {
        if (Batch.Geometry == Geometry && Batch.Surface == Surface)
        {
            Batch.Transforms.Add(Transform);
            return;
        }
    }
    Batches.Add(FBatch{Geometry, Surface, {Transform}});
}

void FAstroWorld::Add(const FString& Shape, FVector Center, FVector Size, FLinearColor Tint,
    FRotator Rotation, float Metal, float Rough, float Glow)
{
    Queue(Mesh(Shape), Material(Tint, Metal, Rough, Glow), FTransform(Rotation, Center * 100, Size));
}

void FAstroWorld::FlushInstances()
{
    for (const FBatch& Batch : Batches)
    {
        auto* Group = NewObject<UInstancedStaticMeshComponent>(Owner);
        Group->SetupAttachment(Owner->GetRootComponent());
        Group->SetMobility(EComponentMobility::Static);
        Group->SetCanEverAffectNavigation(false);
        Group->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Group->SetStaticMesh(Batch.Geometry);
        if (Batch.Surface) Group->SetMaterial(0, Batch.Surface);
        Group->RegisterComponent();
        Group->AddInstances(Batch.Transforms, false, false, false);
    }
    Batches.Empty();
}

void FAstroWorld::BuildCity(const FAstroSession& Session)
{
    for (const FAstroPoint& Building : Session.Points)
    {
        if (Building.Kind != TEXT("facility")) continue;
        const double X = Building.Position.X, Z = Building.Position.Y;
        const FVector Center(-Z, X, Height(X, Z));
        const FTransform Pose(FRotator(0, Building.Rotation, 0), Center * 100, FVector(Building.Scale));
        Queue(Mesh(TEXT("Site_") + Building.Model), nullptr, Pose);
    }
    FlushInstances();
}
