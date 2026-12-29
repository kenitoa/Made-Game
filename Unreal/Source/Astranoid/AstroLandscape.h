#pragma once

#include "CoreMinimal.h"

struct FAstroWorld;
class UDirectionalLightComponent;
class UExponentialHeightFogComponent;
class UMaterialInstanceDynamic;
class USkyLightComponent;

struct FAstroLandscapeState
{
    TWeakObjectPtr<UDirectionalLightComponent> Sun;
    TWeakObjectPtr<USkyLightComponent> Fill;
    TWeakObjectPtr<UExponentialHeightFogComponent> Haze;
    TWeakObjectPtr<UMaterialInstanceDynamic> Projection;
    float LastPhase = -1;
};

namespace AstroLandscape
{
    void Build(FAstroWorld& World);
    void Update(FAstroWorld& World, double Seconds);
}
