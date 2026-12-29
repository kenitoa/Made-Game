#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "AstroAudio.h"
#include "AstroNavigation.h"
#include "AstroSession.h"
#include "AstroWorld.h"
#include "AstroGame.generated.h"

class ACameraActor;
class UPointLightComponent;
class UStaticMeshComponent;

UCLASS()
class ASTRANOID_API AAstroGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AAstroGameMode();
};

struct FAstroHit
{
    FBox2D Box;
    FKey Key;
    int32 Choice = INDEX_NONE;
};

UCLASS()
class ASTRANOID_API AAstroController : public APlayerController
{
    GENERATED_BODY()
public:
    AAstroController();
    virtual void BeginPlay() override;
    virtual void PlayerTick(float DeltaTime) override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;

    FAstroSession S;
    FAstroWorld WorldModel;
    FAstroNavigation Nav;
    TArray<FAstroHit> Hits;
    FString Objective, Prompt;
    const FAstroPoint* Goal = nullptr;
    int32 Selected = 0;
    bool bReady = false, bTouch = false;
    float ScanAge = 10;
    float ScanInterval() const { return Contracts>=6 ? .8f : 1.5f; }
    FVector2D Stick = FVector2D::ZeroVector;
    FVector2D StickOrigin = FVector2D::ZeroVector;
    FVector2D Pointer = FVector2D(-1,-1);
    FVector2D ChartCenter = FVector2D::ZeroVector;
    FBox2D ChartBounds = FBox2D(ForceInit);
    float ChartRadius = 150;

private:
    ACameraActor* Camera = nullptr;
    UPointLightComponent* CabinLight = nullptr;
    UStaticMeshComponent* Preview = nullptr;
    UStaticMeshComponent* DraftModel = nullptr;
    UStaticMeshComponent* Signal = nullptr;
    UStaticMeshComponent* Highland = nullptr;
    UStaticMeshComponent* Workshop = nullptr;
    UStaticMeshComponent* Lighthouse = nullptr;
    UStaticMeshComponent* DroneBody = nullptr;
    UStaticMeshComponent* DroneLine = nullptr;
    TArray<UStaticMeshComponent*> Joints, Modules, Furniture;
    TArray<FTransform> JointTransforms;
    struct FProp
    {
        const FAstroPoint* Point;
        UStaticMeshComponent* Component;
    };
    TArray<FProp> Props;
    TArray<const FAstroPoint*> Interactive;
    const FAstroPoint* Nearest = nullptr;
    const FAstroPoint* Following = nullptr;
    FAstroAudio Audio;
    FString LastDronePhase;
    int32 SceneRevision = -1, LastMenu = -1, LastGate = -1, LastMember = -1;
    int32 DraftMenu = -1, DraftSelection = -1;
    int32 Shards = 0, Contracts = 0;
    float Pitch = -6.f, Zoom = 4.6f, Facing = 0, Phase = 0, Footstep = 0;
    float LastObjective = -1.f;
    double NextSave = 0;
    double NextHostCheck = 0;
    bool bLocalHost = false;
    bool bWebHost = false;
    bool bToggleRun = false, bExhausted = false, bDragging = false;
    FVector2D LastMouse = FVector2D::ZeroVector;
    struct FTouch
    {
        FVector2D Previous = FVector2D::ZeroVector;
        bool bDown = false, bMoving = false, bTurning = false, bPanning = false;
    };
    FTouch Fingers[5];
    TArray<FKey> TapKeys;

    void ReadInput();
    void PanChart(FVector2D Delta);
    bool Tap(FVector2D At);
    bool Pressed(const FKey& Key) const;
    void Actions();
    FVector2D MovementAxis() const;
    void Move(float Dt);
    void Collect(float Radius);
    void Interact(const FAstroPoint* Point);
    void ExitInterior();
    void UpdatePrompt();
    void Cue(const FString& Name);

    UStaticMeshComponent* Object(const FString& Model = FString());
    void BuildScene();
    void RefreshScene();
    void UpdateDraft();
    void RefreshTarget();
    void RenderFrame(float Dt);
    void Animate(float Dt, const FVector& Center);
    void UpdateCamera(const FVector& Center);
};

UCLASS()
class ASTRANOID_API AAstroHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
private:
    AAstroController* Pilot = nullptr;
    float Scale = 1.f;
    float Left = 0.f, Top = 0.f;
    int32 LastMenu = -1;
    UPROPERTY(Transient)
    TObjectPtr<class UTexture2D> Illustration;
    UPROPERTY(Transient)
    TObjectPtr<class UTexture2D> Atlas;
    TArray<FString> Lines;
    void Rect(float X,float Y,float W,float H,FLinearColor Color);
    void Text(const FString& Value,float X,float Y,float Size,FLinearColor Color,float MaxWidth=0);
    void Button(const FString& Caption,FKey Key,float X,float Y,float Width,int32 Choice=INDEX_NONE,bool bPrimary=false);
    void DrawPanel();
    void DrawField();
    void DrawMap(bool Mini=false);
};
