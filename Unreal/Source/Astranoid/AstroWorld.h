#pragma once

#include "CoreMinimal.h"
#include "AstroLandscape.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "UObject/StrongObjectPtrTemplates.h"

struct FAstroSession;

struct FAstroWorld
{
    static constexpr int32 Cells = 240;
    static constexpr double Extent = 172.0;
    static constexpr double Pitch = 2.0 * Extent / Cells;

    AActor* Owner = nullptr;
    FAstroLandscapeState Sky;
    TArray<FVector> Trees;
    TArray<TArray<FString>> Outfits;
    TArray<float> Poses;

    bool Load(FAstroSession& Session);
    float Height(double X, double Z) const { return Sample(X, Z, 0); }
    float Trail(double X, double Z) const { return Sample(X, Z, 1); }
    bool Clear(double X, double Z, float Margin) const;
    UStaticMesh* Mesh(const FString& Name);
    UMaterialInterface* Material(FLinearColor Tint, float Metal = 0.f, float Rough = .65f, float Glow = 0.f);
    UMaterialInterface* VertexMaterial() { return AssetMaterial(TEXT("M_Vertex")); }
    UMaterialInterface* UnlitVertexMaterial() { return AssetMaterial(TEXT("M_Sky")); }
    UMaterialInterface* WaterMaterial() { return AssetMaterial(TEXT("M_Water")); }
    UMaterialInterface* TerrainMaterial() { return AssetMaterial(TEXT("M_Terrain")); }

    void Add(const FString& Shape, FVector Center, FVector Size, FLinearColor Tint,
        FRotator Rotation = FRotator::ZeroRotator, float Metal = 0.f, float Rough = .65f, float Glow = 0.f);
    void FlushInstances();
    void BuildCity(const FAstroSession& Session);

private:
    struct FFinish
    {
        FLinearColor Tint;
        float Metal, Rough, Glow;
        TStrongObjectPtr<UMaterialInterface> Material;
    };
    struct FBatch
    {
        UStaticMesh* Geometry;
        UMaterialInterface* Surface;
        TArray<FTransform> Transforms;
    };

    TArray<float> Ground;
    TArray<TArray<FVector>> PlantingMask;
    TMap<FString, TStrongObjectPtr<UStaticMesh>> Meshes;
    TMap<FString, TStrongObjectPtr<UMaterialInterface>> Materials;
    TArray<FFinish> Finishes;
    TArray<FBatch> Batches;

    float Sample(double X, double Z, int32 Channel) const;
    void Mask(const FVector2D& Center, float Radius);
    UMaterialInterface* AssetMaterial(const FString& Name);
    void Queue(UStaticMesh* Geometry, UMaterialInterface* Surface, const FTransform& Transform);
};
