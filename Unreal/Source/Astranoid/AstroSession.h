#pragma once

#include "CoreMinimal.h"

struct FAstroPoint
{
    FString Id, Label, Kind, Model, Zone;
    FVector2D Position = FVector2D::ZeroVector;
    float Radius = 0;
    FString Theme;
    float Rotation = 0;
    float Scale = 1;
};

struct FAstroChoice
{
    FString Label;
    TFunction<void()> Action;
};

struct FAstroPart
{
    FString Kind;
    int32 X = 0;
    int32 Z = 0;
    int32 Turn = 0;
    bool bOn = false;
};

struct FAstroRelay
{
    FString Id;
    int32 Gate = 0;
    double Time = 0;
    float Stride = 0;
    bool bWarned = false;
    FVector2D Last = FVector2D::ZeroVector;
};

// A visit is transient. Only the first successful repair is saved.
struct FAstroDroneState
{
    bool bActive = false, bWalking = false;
    FString Phase = TEXT("idle");
    FVector2D Position = FVector2D(0,-5);
    FVector2D Target = FVector2D(0,7);
    FVector2D From = FVector2D(0,-5);
    float Yaw = 180, EntryYaw = 0, Remaining = 0;
    int32 Hits = 0, Pulse = 0, Recovery = 0, Lock = 0, Beam = 0;
    int32 Evade = 0, PhaseTick = 0, Method = 0;
    double Accumulator = 0;
};

// Positions use the original map's (east, south) metres. Only the rendering
// boundary converts to Unreal's (north, east, up) centimetres.
struct FAstroSession
{
    TArray<FAstroPoint> Points;
    TArray<FAstroPart> Buildings, Pieces;
    TSet<FString> Flags;
    TMap<FString,int32> Counts;
    FString Zone = TEXT("H");
    FString Plot, Site = TEXT("field"), Interior, Benefit;
    FVector2D Position = FVector2D(0, 92);
    FVector2D Local = FVector2D::ZeroVector;
    TArray<FVector2D> Path;
    FAstroRelay Relay;
    FAstroDroneState Drone;
    double Seconds = 0, RealTime = 0;
    float Yaw = 0, Speed = 0, Energy = 100, BaseClock = 0;
    float Vertical = 0, Altitude = 0, SupportTime = 0;
    bool Grounded = true, Sprinting = false, Gliding = false;
    bool bServiced = false, bNight = false, bReducedMotion = false, bToggleSprint = false;
    int32 Revision = 0;
    int32 SaveSequence = 0;
    bool bSaveBlocked = false, bTeleported = true;
    FString Title, Body, Toast;
    TArray<FAstroChoice> Choices;
    // Transient placement candidates. Only a confirmed choice mutates the save.
    TArray<FAstroPart> Drafts;
    int32 Editing = INDEX_NONE;
    bool bPlacementBlocked = false;
    double ToastEnd = 0, PanelTime = 0;
    int32 MenuRevision = 0;

    const FAstroPoint* Find(const FString& Id) const;
    bool Available(const FAstroPoint& Point) const;
    bool Has(const FString& Flag) const { return Flags.Contains(Flag); }
    void Mark(const FString& Flag) { if (!Has(Flag)) { Flags.Add(Flag); ++Revision; } }
    int32 Count(const FString& Key) const { return Counts.FindRef(Key); }
    void Set(const FString& Key, int32 Value);
    void Panel(const FString& Heading, const FString& Text, TArray<FAstroChoice> Actions = {});
    void Choose(int32 Index);
    void Close();
    void Notify(const FString& Message);
    void Travel(const FString& Destination);
    void GoTo(const FString& Id);
    void Map();
    void Journal();
    void Stop();
    void Relocate(const FVector2D& To);
    void Launch(int32 Bonus);
    void Face(const FVector2D& At);
    void ShowSite(const FString& Name);
    bool Save();
    void Load();
    void Pause();
    void Guide();
    void Settings();
    void StartOver();

    TFunction<void(const FAstroPoint&)> Navigate;
    TFunction<void()> Quit;
};
