#pragma once

#include "CoreMinimal.h"

struct FAstroPoint;
struct FAstroSession;
struct FAstroWorld;

class FAstroNavigation
{
public:
    void Build(const FAstroWorld& World, const FAstroSession& Session);
    void SyncStations();
    float Ground(FVector2D P) const;
    bool Clear(FVector2D P) const;
    FVector2D Recover(FVector2D P) const;
    bool LocalClear(FVector2D P) const;
    bool Route(const FAstroPoint& Target, TArray<FVector2D>& Path);
    float CameraDistance(FVector Pivot, FVector Direction, float Desired) const;

private:
    const FAstroWorld* Landscape = nullptr;
    const FAstroSession* State = nullptr;
    TArray<TArray<FVector>> Obstacles;
    TArray<uint8> Layout, Parents;
    TArray<int32> Frontier;
    TArray<const FAstroPoint*> Stations;
    TArray<FVector2D> ActiveStations;

    void AddObstacle(FVector Circle);
    bool Blocked(FVector2D P, double Height, bool bCamera) const;
    bool Structure(FVector2D P, double Height) const;
};
