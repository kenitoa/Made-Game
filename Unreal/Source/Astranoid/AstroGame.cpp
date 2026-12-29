#include "AstroGame.h"
#include "AstroBase.h"
#include "AstroDrone.h"
#include "AstroHost.h"
#include "AstroStory.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/World.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"

AAstroGameMode::AAstroGameMode()
{
    DefaultPawnClass = nullptr;
    PlayerControllerClass = AAstroController::StaticClass();
    HUDClass = AAstroHUD::StaticClass();
}

AAstroController::AAstroController()
{
    bAutoManageActiveCameraTarget = false;
    bShowMouseCursor = true;
    bEnableTouchEvents = true;
}

void AAstroController::BeginPlay()
{
    Super::BeginPlay();
    if (!IsLocalController()) return;
    bLocalHost=FParse::Param(FCommandLine::Get(),TEXT("AstroLocal"));
    bWebHost=AstroHost::Web();
    if (bWebHost && !AstroHost::Active())
    {
        UKismetSystemLibrary::QuitGame(this,this,EQuitPreference::Quit,false);
        return;
    }
    SetInputMode(FInputModeGameAndUI().SetHideCursorDuringCapture(false).SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock));
    Camera = GetWorld()->SpawnActor<ACameraActor>();
    auto* Lens = Camera->GetCameraComponent();
    Lens->bConstrainAspectRatio = false;
    Lens->SetFieldOfView(90);
    auto& Post = Lens->PostProcessSettings;
    Post.bOverride_AutoExposureMethod = true;
    Post.AutoExposureMethod = AEM_Manual;
    Post.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
    Post.AutoExposureApplyPhysicalCameraExposure = false;
    Post.bOverride_AutoExposureBias = true;
    Post.AutoExposureBias = 0;
    Post.bOverride_BloomIntensity = true;
    Post.BloomIntensity = .35f;
    Post.bOverride_VignetteIntensity = true;
    Post.VignetteIntensity = .24f;
    SetViewTarget(Camera);

    WorldModel.Owner = GetWorld()->SpawnActor<AActor>();
    auto* Root = NewObject<USceneComponent>(WorldModel.Owner);
    Root->SetMobility(EComponentMobility::Static);
    WorldModel.Owner->SetRootComponent(Root);
    Root->RegisterComponent();
    if (!WorldModel.Load(S)) return;
    S.Load();
    S.Navigate = [this](const FAstroPoint& Point)
    {
        if (!S.Interior.IsEmpty() || !S.Grounded || S.Site == TEXT("tour"))
        {
            S.Notify(TEXT("야외 지면에서 이동할 수 있습니다."));
            return;
        }
        if (!Nav.Route(Point,S.Path)) S.Notify(TEXT("경로를 찾지 못했습니다."));
        else Following = &Point;
    };
    S.Quit = [this]() { UKismetSystemLibrary::QuitGame(this,this,EQuitPreference::Quit,false); };
    AstroLandscape::Build(WorldModel);
    WorldModel.BuildCity(S);
    Nav.Build(WorldModel,S);
    S.Position=Nav.Recover(S.Position);
    BuildScene();
    NextSave = S.Seconds + 30;
    bReady = true;
    RenderFrame(0);
}

void AAstroController::EndPlay(const EEndPlayReason::Type Reason)
{
    if (bReady && !S.bSaveBlocked) S.Save();
    bReady = false;
    Audio.Stop();
    Super::EndPlay(Reason);
}

void AAstroController::Cue(const FString& Name)
{
    Audio.Cue(this,Name,1.f - S.Count(TEXT("effectsCut"))*.01f);
}

bool AAstroController::Pressed(const FKey& Key) const
{
    return WasInputKeyJustPressed(Key) || TapKeys.Contains(Key);
}

bool AAstroController::Tap(FVector2D At)
{
    for (const auto& Hit : Hits)
    {
        if (!Hit.Box.IsInside(At)) continue;
        if (Hit.Choice != INDEX_NONE)
        {
            if (LastMenu == S.MenuRevision)
            {
                Cue(TEXT("press"));
                S.Choose(Hit.Choice);
            }
        }
        else TapKeys.Add(Hit.Key);
        return true;
    }
    return false;
}

void AAstroController::PanChart(FVector2D Delta)
{
    ChartCenter-=Delta*(2*ChartRadius/FMath::Max(1.,ChartBounds.GetSize().X));
    const double Limit=FAstroWorld::Extent-ChartRadius;
    ChartCenter.X=FMath::Clamp(ChartCenter.X,-Limit,Limit);
    ChartCenter.Y=FMath::Clamp(ChartCenter.Y,-Limit,Limit);
}

void AAstroController::ReadInput()
{
    TapKeys.Reset();
    int32 Width, Height;
    GetViewportSize(Width,Height);
    if (Width<=0 || Height<=0) return;
    const bool Chart=S.Title==TEXT("기지 지도");
    auto Look = [this,Width](FVector2D Change)
    {
        if (S.Drone.bActive) return;
        S.Yaw = FRotator::NormalizeAxis(S.Yaw + float(Change.X*165/Width));
        Pitch = FMath::Clamp(Pitch - float(Change.Y*135/Width), -66.f, 38.f);
        S.Stop();
    };
    float X = 0, Y = 0;
    if (GetMousePosition(X,Y))
    {
        Pointer = FVector2D(X,Y);
        if (!S.Drafts.IsEmpty() && !Pointer.Equals(LastMouse, .5))
            for (const auto& Hit:Hits)
                if (Hit.Choice!=INDEX_NONE && Hit.Box.IsInside(Pointer)) Selected=Hit.Choice;
        if (WasInputKeyJustPressed(EKeys::LeftMouseButton))
        {
            bTouch = false;
            bDragging = !Tap(Pointer) && (S.Title.IsEmpty() || (Chart && ChartBounds.IsInside(Pointer)));
        }
        else if (bDragging && IsInputKeyDown(EKeys::LeftMouseButton))
        {
            if (Chart) PanChart(Pointer - LastMouse);
            else if (S.Title.IsEmpty()) Look(Pointer - LastMouse);
        }
        LastMouse = Pointer;
    }
    if (!IsInputKeyDown(EKeys::LeftMouseButton)) bDragging = false;
    Stick = FVector2D::ZeroVector;
    for (int32 I=0; I<UE_ARRAY_COUNT(Fingers); ++I)
    {
        bool Down = false;
        GetInputTouchState(static_cast<ETouchIndex::Type>(I),X,Y,Down);
        auto& Finger = Fingers[I];
        if (!Down) { Finger = {}; continue; }
        bTouch = true;
        const FVector2D Here(X,Y);
        if (!Finger.bDown)
        {
            Finger.bDown = true;
            if (Chart && ChartBounds.IsInside(Here)) Finger.bPanning=true;
            else if (!Tap(Here) && S.Title.IsEmpty())
            {
                Finger.bMoving = X < Width*.46f;
                Finger.bTurning = !Finger.bMoving;
                if (Finger.bMoving) StickOrigin = Here;
            }
        }
        else if (Chart && Finger.bPanning) PanChart(Here - Finger.Previous);
        else if (S.Title.IsEmpty())
        {
            if (Finger.bMoving)
            {
                Stick = (Here - StickOrigin)/(Height*.115);
                if (Stick.SizeSquared()>1) Stick.Normalize();
            }
            if (Finger.bTurning) Look(Here - Finger.Previous);
        }
        Finger.Previous = Here;
    }
}

void AAstroController::Actions()
{
    if (!S.Title.IsEmpty())
    {
        const int32 N = S.Choices.Num();
        if (Pressed(EKeys::Escape) || (Pressed(EKeys::M) && S.Title==TEXT("기지 지도"))
            || (Pressed(EKeys::J) && S.Title==TEXT("탐사 일지"))) S.Close();
        else if (N && (Pressed(EKeys::Down) || Pressed(EKeys::Right))) Selected = (Selected+1)%N;
        else if (N && (Pressed(EKeys::Up) || Pressed(EKeys::Left))) Selected = (Selected+N-1)%N;
        else if (Pressed(EKeys::Enter)) { Cue(TEXT("press")); S.Choose(Selected); }
        else if (S.Title==TEXT("기지 지도"))
        {
            if (Pressed(EKeys::MouseScrollUp) || Pressed(EKeys::Add) || Pressed(EKeys::Equals))
                ChartRadius=FMath::Max(24.f,ChartRadius*.7f);
            else if (Pressed(EKeys::MouseScrollDown) || Pressed(EKeys::Subtract) || Pressed(EKeys::Hyphen))
                ChartRadius=FMath::Min(150.f,ChartRadius/.7f);
            else if (Pressed(EKeys::Home)) { ChartRadius=150; ChartCenter=FVector2D::ZeroVector; }
            else if (Pressed(EKeys::F)) { ChartRadius=54; ChartCenter=S.Position; }
            else if (Pressed(EKeys::T) && Goal) { ChartRadius=54; ChartCenter=Goal->Position; }
            PanChart(FVector2D::ZeroVector);
        }
        return;
    }
    if (S.Drone.bActive)
    {
        if (Pressed(EKeys::One)) AstroBase::Hotkey(S,1);
        if (Pressed(EKeys::Two)) AstroBase::Hotkey(S,2);
        if (Pressed(EKeys::Three)) AstroBase::Hotkey(S,3);
        return;
    }
    if (S.Site == TEXT("tour"))
    {
        if (Pressed(EKeys::Escape)) AstroBase::Home(S);
        return;
    }
    if (!S.Interior.IsEmpty())
    {
        if (Pressed(EKeys::Escape)) ExitInterior();
        else if (Pressed(EKeys::E) || Pressed(EKeys::F)) Interact(nullptr);
        else if (Pressed(EKeys::H)) S.Guide();
        return;
    }
    if (Pressed(EKeys::Escape)) return S.Pause();
    if (Pressed(EKeys::J)) return S.Journal();
    if (Pressed(EKeys::H)) return S.Guide();
    if (Pressed(EKeys::M)) return S.Map();
    if (Pressed(EKeys::B)) return AstroBase::Home(S);
    if (Pressed(EKeys::K)) return AstroBase::Menu(S);
    if (Pressed(EKeys::T))
    {
        if (Goal) S.GoTo(Goal->Id);
        else S.Journal();
        return;
    }
    if (Pressed(EKeys::E) || Pressed(EKeys::F)) return Interact(Nearest);
    static const FKey Party[] = {EKeys::One,EKeys::Two,EKeys::Three,EKeys::C,EKeys::G};
    for (int32 I=0; I<UE_ARRAY_COUNT(Party); ++I)
        if (Pressed(Party[I])) return AstroBase::Hotkey(S,I+1);

    if (Pressed(EKeys::MouseScrollUp)) Zoom = FMath::Max(2.75f,Zoom-.4f);
    if (Pressed(EKeys::MouseScrollDown)) Zoom = FMath::Min(8.f,Zoom+.4f);
    if (Pressed(EKeys::LeftShift) || Pressed(EKeys::RightShift)) bToggleRun = !bToggleRun;
    if (Pressed(EKeys::SpaceBar))
    {
        S.Stop();
        if (S.Grounded)
        {
            const bool Fan = FVector2D::DistSquared(S.Position,FVector2D(-88,20))<=25;
            S.Vertical = Fan && S.Count(TEXT("lift")) ? 18 : Fan && S.Has(TEXT("b02")) ? 15 : 8.2f;
            S.Grounded = false;
            Cue(TEXT("press"));
        }
        else if (!bExhausted && S.Vertical<=8.2f)
        {
            S.Gliding = !S.Gliding;
            if (S.Gliding) S.Vertical = FMath::Max(0.f,S.Vertical);
        }
    }
    if (Pressed(EKeys::Q))
    {
        if (AstroStory::IsRacing(S)) return AstroStory::Scan(S);
        if (ScanAge < ScanInterval()) return S.Notify(TEXT("스캔 충전 중"));
        ScanAge = 0;
        Cue(TEXT("record"));
        Collect(S.Has(TEXT("calibrated")) || S.Benefit==TEXT("science") ? 15.f : 10.f);
        AstroStory::Scan(S);
    }
}

FVector2D AAstroController::MovementAxis() const
{
    FVector2D Axis = Stick;
    Axis.X += int32(IsInputKeyDown(EKeys::D)||IsInputKeyDown(EKeys::Right)) - int32(IsInputKeyDown(EKeys::A)||IsInputKeyDown(EKeys::Left));
    Axis.Y += int32(IsInputKeyDown(EKeys::S)||IsInputKeyDown(EKeys::Down)) - int32(IsInputKeyDown(EKeys::W)||IsInputKeyDown(EKeys::Up));
    return Axis;
}

void AAstroController::Move(float Dt)
{
    const bool Local = S.Site == TEXT("tour") || !S.Interior.IsEmpty();
    FVector2D& P = Local ? S.Local : S.Position;
    const FVector2D Axis = MovementAxis();
    if (Axis.SizeSquared()>.01) { S.Stop(); Following = nullptr; }
    const double Radians = FMath::DegreesToRadians(double(S.Yaw));
    const FVector2D North(FMath::Sin(Radians),-FMath::Cos(Radians));
    FVector2D Direction = FVector2D(-North.Y,North.X)*Axis.X - North*Axis.Y;
    if (!S.Path.IsEmpty() && Following)
    {
        if (FVector2D::Distance(P,Following->Position)<Following->Radius-.14)
        {
            S.Stop();
            if (Following->Kind != TEXT("signal")) Interact(Following);
            else S.Notify(TEXT("Q로 탐색하세요."));
            Following = nullptr;
            return;
        }
        Direction = S.Path.Last()-P;
        if (Direction.SizeSquared()<.04 && S.Path.Num()>1) S.Path.Pop(EAllowShrinking::No);
        if (!Direction.IsNearlyZero())
        {
            const float TargetYaw = float(FMath::RadiansToDegrees(FMath::Atan2(Direction.X,-Direction.Y)));
            S.Yaw = FMath::FixedTurn(S.Yaw,TargetYaw,Dt*165.f);
        }
    }
    if (S.Energy>=20) bExhausted = false;
    const bool Running = !Stick.IsNearlyZero() ? Stick.SizeSquared()>.78 : S.bToggleSprint ? bToggleRun :
        IsInputKeyDown(EKeys::LeftShift)||IsInputKeyDown(EKeys::RightShift);
    S.Sprinting = !Local && S.Grounded && !bExhausted && !Direction.IsNearlyZero() && (Running||!S.Path.IsEmpty());
    if (S.Sprinting || (S.Gliding && Shards<12))
    {
        const bool Boost = S.Benefit == (S.Gliding ? TEXT("engineering") : TEXT("living"));
        const float Cost = S.Gliding ? 9.f : Contracts>=3 ? 10.f : 13.f;
        S.Energy = FMath::Max(0.f,S.Energy - Dt*Cost*(Boost?.5f:1.f));
        if (S.Energy<=0) { bExhausted = true; S.Gliding = false; }
    }
    else if (S.Grounded) S.Energy = FMath::Min(100.f,S.Energy+Dt*18.f);
    if (S.Gliding && Direction.IsNearlyZero()) Direction = North;
    const float Pace = Local ? 2.8f : (S.Gliding ? 10.f : S.Sprinting ? 9.6f : 5.2f) * (S.Count(TEXT("wind")) ? 1.4f : 1.f);
    const FVector2D Start = P;
    const double Stride = S.Path.IsEmpty() ? Pace*Dt : FMath::Min(double(Pace*Dt),Direction.Size());
    const FVector2D Delta = Direction.GetSafeNormal()*Stride;
    const int32 Steps = FMath::Max(1,FMath::CeilToInt32(Delta.Size()/.11));
    auto Free = [this,Local](FVector2D Point){ return Local ? Nav.LocalClear(Point) : Nav.Clear(Point); };
    if (!Delta.IsNearlyZero())
    {
        const FVector2D Step = Delta / Steps;
        for (int32 I=0; I<Steps; ++I)
        {
            if (Free(P+Step)) P+=Step;
            else if (Free(P+FVector2D(Step.X,0))) P.X+=Step.X;
            else if (Free(P+FVector2D(0,Step.Y))) P.Y+=Step.Y;
        }
    }
    const float Moved = float((P-Start).Size());
    S.Speed = Moved/FMath::Max(Dt,.0001f);
    if (Moved>.0001f)
    {
        Facing = FMath::FixedTurn(Facing,float(FMath::RadiansToDegrees(FMath::Atan2(P.X-Start.X,Start.Y-P.Y))),Dt*600.f);
        Footstep += Moved;
        if (S.Grounded && Footstep>(S.Sprinting?2.05f:1.52f))
        {
            Cue(Local||Nav.Ground(P)>WorldModel.Height(P.X,P.Y)+.1f ? TEXT("metal") : TEXT("soil"));
            Footstep=0;
        }
    }
    else if (!S.Path.IsEmpty() && !Delta.IsNearlyZero()) S.Stop();
    if (Local) return;
    if (!S.Grounded)
    {
        S.Vertical = FMath::Max(S.Gliding ? -1.3f : -22.f,S.Vertical - Dt*(S.Gliding?7.f:16.f));
        S.Altitude += S.Vertical*Dt + Nav.Ground(Start)-Nav.Ground(P);
        if (S.Altitude<=0)
        {
            S.Altitude = S.Vertical = 0;
            S.Grounded = true;
            S.Gliding = false;
            P=Nav.Recover(P);
        }
    }
    const TCHAR* Region = P.Y < -39 && FMath::Abs(P.X)<-P.Y+8 ? TEXT("O") :
        FMath::Abs(P.X)<FMath::Max(39.,P.Y*.6+14) ? TEXT("H") : P.X<0 ? TEXT("S") : TEXT("R");
    if (S.Zone!=Region)
    {
        S.Zone = Region;
        S.Mark(TEXT("visit-")+S.Zone);
        ++S.Revision;
    }
    Collect(0);
    AstroStory::Tick(S,Dt);
}

void AAstroController::Collect(float Radius)
{
    for (const auto& Prop : Props)
    {
        const auto& P = *Prop.Point;
        if (P.Kind != TEXT("collectible") || S.Has(P.Id)) continue;
        const float Distance = FMath::Max(P.Radius,Radius);
        const float Difference = Nav.Ground(S.Position)+S.Altitude-Nav.Ground(P.Position);
        if (FVector2D::DistSquared(P.Position,S.Position)+Difference*Difference>Distance*Distance) continue;
        S.Mark(P.Id);
        S.Energy = 100;
        ++Shards;
        Cue(TEXT("record"));
        S.Notify(Shards==12 ? TEXT("별빛 수집 완료 · 무제한 활공 해제") : FString::Printf(TEXT("별빛 조각   %d / 12"),Shards));
    }
}

void AAstroController::UpdatePrompt()
{
    Nearest = nullptr;
    if (!S.Interior.IsEmpty())
    {
        const auto P = S.Local;
        if (FMath::Abs(P.X)<1.95 && P.Y<-1.72) Prompt=TEXT("기록 단말");
        else if (P.X<-1.88 && FMath::Abs(P.Y+.5)<2.1) Prompt=TEXT("설비 점검");
        else if (P.X>1.88 && FMath::Abs(P.Y-.65)<1.78) Prompt=TEXT("조명 전환");
        else if (FMath::Abs(P.X)<1.8 && P.Y>2.75) Prompt=TEXT("기지로 나가기");
        else Prompt.Reset();
        return;
    }
    double Best=MAX_dbl;
    for (const auto* Point : Interactive)
    {
        const double D = FVector2D::DistSquared(S.Position,Point->Position);
        if (D>Point->Radius*Point->Radius || D>=Best) continue;
        Nearest=Point;
        Best=D;
    }
    if (Nearest) Prompt=Nearest->Label;
    else Prompt.Reset();
}

void AAstroController::ExitInterior()
{
    if (S.bServiced)
    {
        S.Energy = 100;
        S.SupportTime = 45;
        S.Benefit = S.Find(S.Interior)->Theme;
        S.Mark(S.Interior);
        S.Notify(TEXT("설비 점검 완료 · 45초간 탐사 지원"));
    }
    S.Interior.Reset();
    S.bServiced = false;
    S.Yaw = Facing = 0;
    ++S.Revision;
    Cue(TEXT("travel"));
}

void AAstroController::Interact(const FAstroPoint* Point)
{
    S.Stop();
    if (!S.Interior.IsEmpty())
    {
        if (Prompt==TEXT("기지로 나가기")) ExitInterior();
        else if (Prompt==TEXT("설비 점검"))
        {
            S.bServiced = true;
            S.Notify(TEXT("점검 완료 · 밖으로 나가면 탐사 지원을 받습니다."));
            Cue(TEXT("record"));
        }
        else if (Prompt==TEXT("조명 전환")) S.bNight = !S.bNight;
        else if (Prompt==TEXT("기록 단말"))
            S.Panel(S.Find(S.Interior)->Label,TEXT("왼쪽 설비를 점검하면 추진력을 회복합니다. 오른쪽 제어반에서 조명을 바꿀 수 있습니다."));
        return;
    }
    if (!Point || !S.Grounded) return;
    if (Point->Kind==TEXT("entrance"))
    {
        S.Interior = Point->Id;
        S.Relay = {};
        S.Local = FVector2D(0,2.3);
        S.Yaw = Facing = 0;
        S.bServiced = S.bNight = false;
        ++S.Revision;
        Cue(TEXT("travel"));
    }
    else if (!AstroStory::Interact(S,Point->Id)) AstroBase::Interact(S,Point->Id);
}

void AAstroController::PlayerTick(float DeltaTime)
{
    Super::PlayerTick(DeltaTime);
    if ((bLocalHost || bWebHost) && FPlatformTime::Seconds()>=NextHostCheck)
    {
        NextHostCheck=FPlatformTime::Seconds()+2;
        if (bWebHost ? !AstroHost::Active() : FPaths::FileExists(FPaths::ProjectSavedDir()/TEXT("LocalStop")))
        {
            UKismetSystemLibrary::QuitGame(this,this,EQuitPreference::Quit,false);
            return;
        }
    }
    if (!bReady) return;
    const float Dt = FMath::Min(.08f,DeltaTime);
    S.RealTime += Dt;
    const int32 Menu = S.MenuRevision;
    ReadInput();
    if (Menu==S.MenuRevision) Actions();
    if (LastMenu!=S.MenuRevision)
    {
        LastMenu=S.MenuRevision;
        Selected=0;
        bDragging=false;
    }
    if (SceneRevision!=S.Revision) Nav.SyncStations();
    if (S.Grounded && (S.bTeleported || SceneRevision!=S.Revision)) S.Position=Nav.Recover(S.Position);
    if (S.Title.IsEmpty())
    {
        S.Seconds += Dt;
        ScanAge += Dt;
        AstroBase::Tick(S,Dt);
        if (S.SupportTime>0 && (S.SupportTime-=Dt)<=0) S.Benefit.Reset();
        if (S.Drone.bActive)
        {
            const auto& D=S.Drone;
            const int32 PreviousHits=D.Hits;
            const bool Fresh=Menu==S.MenuRevision;
            AstroDrone::Step(S,Dt,MovementAxis().GetSafeNormal(),Fresh && (Pressed(EKeys::E)||Pressed(EKeys::F)),
                Fresh && Pressed(EKeys::SpaceBar),Fresh && Pressed(EKeys::C),Fresh && Pressed(EKeys::Escape));
            if (D.bActive && LastDronePhase!=D.Phase)
            {
                LastDronePhase=D.Phase;
                if (D.Phase==TEXT("aim")) Cue(TEXT("warning"));
                else if (D.Phase==TEXT("dash")) Cue(TEXT("travel"));
                else if (D.Phase==TEXT("vent")) Cue(TEXT("metal"));
                else if (D.Phase==TEXT("offline")) Cue(TEXT("relay"));
            }
            else if (D.Hits>PreviousHits) Cue(TEXT("metal"));
            Facing=S.Yaw;
        }
        else
        {
            LastDronePhase.Reset();
            Move(Dt);
            UpdatePrompt();
        }
    }
    if (S.bTeleported)
    {
        S.bTeleported=false;
        Facing=S.Yaw;
        bToggleRun=bExhausted=false;
        NextSave=S.Seconds+30;
    }
    if (S.Seconds>=NextSave)
    {
        if (!S.bSaveBlocked) S.Save();
        NextSave=S.Seconds+30;
    }
    Audio.Update(this,S.RealTime,1.f-S.Count(TEXT("musicCut"))*.01f);
    RenderFrame(Dt);
}
