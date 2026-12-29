#include "AstroGame.h"
#include "AstroStory.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
FVector Field(const FVector2D& P, double Height)
{
    return FVector(-P.Y,P.X,Height)*100;
}

// The habitat and construction previews use the same sky and lighting.
const FVector Studio(0,0,27000);

FVector PartLocation(const FAstroPart& Part,bool Deck)
{
    if (!Deck) return Studio+Field(FVector2D(Part.X*2-9,Part.Z*2-9),0);
    const int32 Size=Part.Kind==TEXT("tower") || Part.Kind.StartsWith(TEXT("lamp")) ? 1 : 2;
    return Field(FVector2D(6+2*Part.X+Size,5+2*Part.Z+Size),4.8);
}

FTransform Pose(const TArray<float>& Poses, int32 Clip, int32 Frame, int32 Joint)
{
    const float* Data = Poses.GetData()+((Clip*32+Frame)*22+Joint)*10;
    const FQuat Rotation(Data[3],Data[4],Data[5],Data[6]);
    return FTransform(Rotation.GetNormalized(),FVector(Data[0],Data[1],Data[2]),FVector(Data[7],Data[8],Data[9]));
}

bool IsStation(const FString& Model)
{
    return Model==TEXT("terminal") || Model==TEXT("box") || Model==TEXT("sensor") || Model==TEXT("bot");
}
}

UStaticMeshComponent* AAstroController::Object(const FString& Model)
{
    auto* Part = NewObject<UStaticMeshComponent>(WorldModel.Owner);
    Part->SetMobility(EComponentMobility::Movable);
    Part->SetupAttachment(WorldModel.Owner->GetRootComponent());
    Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Part->SetCanEverAffectNavigation(false);
    if (!Model.IsEmpty()) Part->SetStaticMesh(WorldModel.Mesh(Model));
    Part->RegisterComponent();
    return Part;
}

void AAstroController::BuildScene()
{
    for (const auto& Point : S.Points)
    {
        if (Point.Kind==TEXT("facility") || Point.Kind==TEXT("signal")) continue;
        if (Point.Kind==TEXT("entrance") || Point.Id.StartsWith(TEXT("P2-"))) continue;
        auto* Body = Object(TEXT("Site_")+Point.Model);
        Body->SetWorldLocation(Field(Point.Position,Nav.Ground(Point.Position)));
        Body->SetCullDistance(Point.Kind==TEXT("npc")?7500.f:9600.f);
        Props.Add({&Point,Body});
    }
    Object(TEXT("Yard"));
    Highland=Object();
    Workshop=Object(TEXT("Deck"));
    Lighthouse=Object(TEXT("Beacon"));
    Lighthouse->SetWorldLocation(FVector(0,0,Nav.Ground(FVector2D(4,8.4))*100));
    Signal=Object();
    DroneBody=Object();
    DroneLine=Object(TEXT("Cube"));
    DroneLine->SetCastShadow(false);
    Preview=Object();
    Preview->SetWorldLocation(Studio);
    DraftModel=Object();
    DraftModel->SetCastShadow(false);
    CabinLight=NewObject<UPointLightComponent>(WorldModel.Owner);
    CabinLight->SetMobility(EComponentMobility::Movable);
    CabinLight->SetupAttachment(WorldModel.Owner->GetRootComponent());
    CabinLight->SetRelativeLocation(Studio+FVector(0,0,330));
    CabinLight->SetAttenuationRadius(1400);
    CabinLight->SetCastShadows(false);
    CabinLight->SetLightColor(FLinearColor(.84f,.93f,1));
    CabinLight->RegisterComponent();
    JointTransforms.SetNum(22);
    for (int32 I=0; I<22; ++I) Joints.Add(Object());
}

void AAstroController::RefreshTarget()
{
    LastGate=S.Relay.Gate;
    LastObjective=float(S.RealTime);
    Goal=S.Find(AstroStory::Target(S));
    Objective=AstroStory::Objective(S);
    if (Goal && Goal->Kind==TEXT("signal"))
    {
        Signal->SetStaticMesh(WorldModel.Mesh(TEXT("Site_")+Goal->Model));
        Signal->SetWorldLocationAndRotation(Field(Goal->Position,Nav.Ground(Goal->Position)),FRotator(0,Goal->Rotation,0));
        Signal->SetVisibility(true);
    }
    else Signal->SetVisibility(false);
}

void AAstroController::RefreshScene()
{
    SceneRevision=S.Revision;
    RefreshTarget();
    Interactive.Reset();
    for (const auto& P:S.Points)
        if (P.Kind!=TEXT("facility") && P.Kind!=TEXT("signal") && P.Kind!=TEXT("collectible") && S.Available(P))
            Interactive.Add(&P);
    Shards=0;
    Contracts=AstroStory::CompletedContracts(S);
    for (auto& Prop : Props)
    {
        const auto& P=*Prop.Point;
        const bool Collected=P.Kind==TEXT("collectible") && S.Has(P.Id);
        if (Collected) ++Shards;
        if (P.Kind==TEXT("collectible")) Prop.Component->SetWorldLocation(Field(P.Position,Nav.Ground(P.Position)+1.16));
        Prop.Component->SetVisibility(S.Available(P) && !Collected && !(P.Model==TEXT("danbi") && S.Count(TEXT("member"))==1));
        if (IsStation(P.Model))
        {
            const bool Powered=S.Has(P.Id) || (P.Id==TEXT("B-terminal") && S.Has(TEXT("b01")));
            Prop.Component->SetStaticMesh(WorldModel.Mesh(TEXT("Site_")+P.Model+(Powered?TEXT("_on"):TEXT(""))));
        }
    }
    const int32 Member=FMath::Clamp(S.Count(TEXT("member")),0,2);
    if (LastMember!=Member)
    {
        LastMember=Member;
        for (int32 I=0; I<Joints.Num(); ++I)
        {
            const auto& Name=WorldModel.Outfits[Member][I];
            Joints[I]->SetStaticMesh(Name.IsEmpty()?nullptr:WorldModel.Mesh(Name));
        }
    }
    Highland->SetStaticMesh(WorldModel.Mesh(FString::Printf(TEXT("Hill_%d"),S.Count(TEXT("stage")))));
    Workshop->SetVisibility(S.Has(TEXT("deck")));
    Lighthouse->SetVisibility(S.Has(TEXT("commissioned")));
    while (Modules.Num()<S.Buildings.Num()) Modules.Add(Object());
    for (int32 I=0; I<Modules.Num(); ++I)
    {
        auto* Part=Modules[I];
        Part->SetVisibility(S.Buildings.IsValidIndex(I));
        if (!S.Buildings.IsValidIndex(I)) continue;
        const FAstroPart& Module=S.Buildings[I];
        UStaticMesh* Model=WorldModel.Mesh(TEXT("Base_")+Module.Kind);
        if (Part->GetStaticMesh()!=Model)
        {
            Part->SetStaticMesh(Model);
            Part->SetMaterial(0,nullptr);
            Part->CreateDynamicMaterialInstance(0);
        }
        if (auto* Finish=Cast<UMaterialInstanceDynamic>(Part->GetMaterial(0)))
            Finish->SetScalarParameterValue(TEXT("Glow"),Module.bOn ? 3.f : .04f);
        Part->SetWorldLocationAndRotation(PartLocation(Module,true),FRotator(0,Module.Turn*90,0));
    }
    const bool Tour=S.Site==TEXT("tour");
    const FString& Theme=Tour?S.Plot:S.Site;
    const bool Plot=Theme==TEXT("grove") || Theme==TEXT("orbit");
    FString Inside;
    if (!S.Interior.IsEmpty()) Inside=TEXT("Room_")+S.Find(S.Interior)->Theme;
    else if (Plot) Inside=TEXT("Plot_")+Theme;
    else if (S.Site==TEXT("yard")) Inside=TEXT("Repair");
    Preview->SetStaticMesh(Inside.IsEmpty()?nullptr:WorldModel.Mesh(Inside));
    CabinLight->SetVisibility(!Inside.IsEmpty());
    const bool Furnished=Plot && Theme==S.Plot;
    if (Furnished) while (Furniture.Num()<S.Pieces.Num()) Furniture.Add(Object());
    for (int32 I=0; I<Furniture.Num(); ++I)
    {
        auto* Part=Furniture[I];
        const bool Used=Furnished && S.Pieces.IsValidIndex(I);
        Part->SetVisibility(Used);
        if (!Used) continue;
        const auto& Piece=S.Pieces[I];
        Part->SetStaticMesh(WorldModel.Mesh(TEXT("Piece_")+Piece.Kind));
        Part->SetWorldLocationAndRotation(PartLocation(Piece,false),FRotator(0,Piece.Turn*90,0));
    }
    DraftMenu=INDEX_NONE;
}

void AAstroController::UpdateDraft()
{
    if (DraftMenu==S.MenuRevision && DraftSelection==Selected) return;
    DraftMenu=S.MenuRevision;
    DraftSelection=Selected;
    const bool Deck=S.Site==TEXT("deck");
    const int32 Index=Deck ? Selected : 0;
    const bool Show=S.Drafts.IsValidIndex(Index);
    DraftModel->SetVisibility(Show);
    auto& Parts=Deck ? Modules : Furniture;
    if (Parts.IsValidIndex(S.Editing)) Parts[S.Editing]->SetVisibility(!Show);
    if (!Show) return;
    const auto& Draft=S.Drafts[Index];
    DraftModel->SetStaticMesh(WorldModel.Mesh(FString(Deck ? TEXT("Base_") : TEXT("Piece_"))+Draft.Kind));
    const FLinearColor Tint=S.bPlacementBlocked ? FLinearColor(1,.135f,.04f) : FLinearColor(.06f,.83f,1.f);
    DraftModel->SetMaterial(0,WorldModel.Material(Tint,.15f,.36f,.65f));
    DraftModel->SetWorldLocationAndRotation(PartLocation(Draft,Deck)+FVector(0,0,3),FRotator(0,Draft.Turn*90,0));
}

void AAstroController::Animate(float Dt,const FVector& Center)
{
    if (S.Site!=TEXT("field") && !S.Drone.bActive)
    {
        for (auto* Joint:Joints) Joint->SetVisibility(false);
        return;
    }
    const int32 Clip=S.Gliding ? 4 : !S.Grounded ? 3 : S.Speed<.15f ? 0 : S.Sprinting ? 2 : 1;
    const float Frequencies[]={1/2.67f,1/.612f,1/.504f,1.f,1/1.75f};
    const float Rate=Clip==1 ? S.Speed/4.8f : Clip==2 ? S.Speed/9.6f : 1.f;
    Phase=FMath::Fmod(Phase+Dt*Rate*Frequencies[Clip]*32,32.f);
    const int32 Frame=int32(Phase);
    const FTransform Parent(FRotator(0,Facing,0),Center);
    for (int32 I=0; I<Joints.Num(); ++I)
    {
        auto* Joint=Joints[I];
        if (!Joint->GetStaticMesh()) continue;
        FTransform Local;
        Local.Blend(Pose(WorldModel.Poses,Clip,Frame,I),Pose(WorldModel.Poses,Clip,(Frame+1)%32,I),Phase-Frame);
        auto& JointPose=JointTransforms[I];
        if (Dt<=0 || S.bReducedMotion) JointPose=Local;
        else JointPose.BlendWith(Local,1.f-FMath::Exp(-Dt*28));
        const bool Visible=JointPose.GetScale3D().GetMax()>.01;
        Joint->SetVisibility(Visible);
        if (Visible) Joint->SetWorldTransform(JointPose*Parent);
    }
}

void AAstroController::UpdateCamera(const FVector& Center)
{
    FVector Eye;
    FRotator Rotation(Pitch,S.Yaw,0);
    if (S.Drone.bActive)
    {
        Eye=Studio+FVector(-640,0,2200);
        Rotation=(Studio-Eye).Rotation();
    }
    else if (S.Site==TEXT("tour"))
        Eye=Center+FVector(0,0,164);
    else if (S.Site==TEXT("field"))
    {
        const bool Indoor=!S.Interior.IsEmpty();
        const FVector Pivot=Center*.01+FVector(0,0,Indoor?1.38:1.49);
        const FVector Back=-Rotation.Vector();
        float Distance=Indoor?2.5f:Nav.CameraDistance(Pivot,Back,Zoom);
        if (Indoor)
        {
            const FVector Local=Pivot-Studio*.01;
            while (Distance>.15f)
            {
                const FVector Probe=Local+Back*Distance;
                if (FMath::Abs(Probe.X)<4.7 && FMath::Abs(Probe.Y)<4.7 && Probe.Z<3.45 && Probe.Z>.22) break;
                Distance-=.1f;
            }
        }
        Eye=(Pivot+Back*Distance)*100;
        if (Distance<.64f) for (auto* Joint : Joints) Joint->SetVisibility(false);
    }
    else
    {
        const bool Deck=S.Site==TEXT("deck");
        const bool Yard=S.Site==TEXT("yard");
        const FVector Focus=Deck?Field(FVector2D(12,10),6):Studio+FVector(0,0,130);
        const FVector Offset=Deck?FVector(-1080,0,1460):Yard?FVector(-615,0,190):FVector(-1350,0,2510);
        Eye=Focus+Offset;
        Rotation=(-Offset).Rotation();
        // Keep the working area on the left while the controls occupy the right.
        Eye.Y+=Offset.Size()*.39;
    }
    Camera->SetActorLocationAndRotation(Eye,Rotation);
}

void AAstroController::RenderFrame(float Dt)
{
    AstroLandscape::Update(WorldModel,S.Seconds);
    if (SceneRevision!=S.Revision) RefreshScene();
    else if (LastGate!=S.Relay.Gate || (LastGate>0 && S.RealTime-LastObjective>=.1)) RefreshTarget();
    UpdateDraft();
    const bool Indoor=!S.Interior.IsEmpty();
    const bool Local=Indoor || S.Site==TEXT("tour") || S.Drone.bActive;
    const FVector Center=Local?Studio+Field(S.Local,0):Field(S.Position,Nav.Ground(S.Position)+S.Altitude);
    const auto& D=S.Drone;
    DroneBody->SetVisibility(S.Site==TEXT("yard"));
    const bool Aim=D.bActive && D.Phase==TEXT("aim");
    const bool Beam=D.bActive && D.Beam>0;
    DroneLine->SetVisibility(Aim || Beam);
    if (S.Site==TEXT("yard"))
    {
        const FVector Unit=Studio+Field(D.bActive ? D.Position : FVector2D::ZeroVector,D.Phase==TEXT("offline")?.45:1.25);
        DroneBody->SetStaticMesh(WorldModel.Mesh(D.Phase==TEXT("vent") ? TEXT("Venting") : TEXT("Drone")));
        DroneBody->SetWorldLocationAndRotation(Unit,FRotator(0,D.Yaw+180,0));
        if (Aim || Beam)
        {
            const FVector From=Beam ? Center+FVector(0,0,100) : Studio+Field(D.From,.045);
            const FVector End=Beam ? Unit : Studio+Field(D.Target,.045);
            DroneLine->SetWorldLocationAndRotation((From+End)*.5,(End-From).Rotation());
            DroneLine->SetWorldScale3D(FVector((End-From).Size()/100,Beam?.07:.26,.045));
            DroneLine->SetMaterial(0,WorldModel.Material(Beam ? FLinearColor(.1f,1,1) : FLinearColor(1,.15f,.015f),0,.45f,2.4f));
        }
    }
    if (Indoor) CabinLight->SetIntensity(S.bNight?55.f:540.f);
    else if (S.Site!=TEXT("field")) CabinLight->SetIntensity(520.f);
    Animate(S.Title.IsEmpty()?Dt:0,Center);
    UpdateCamera(Center);
    if (!S.Title.IsEmpty() || Local || S.bReducedMotion) return;
    for (const auto& Prop : Props)
    {
        const auto& P=*Prop.Point;
        if (!Prop.Component->IsVisible()) continue;
        const double Distance=FVector2D::DistSquared(S.Position,P.Position);
        if (P.Kind==TEXT("collectible") && Distance<75*75)
        {
            Prop.Component->SetWorldLocationAndRotation(Field(P.Position,Nav.Ground(P.Position)+1.16+.13*FMath::Sin(S.Seconds*2+P.Position.X)),
                FRotator(0,S.Seconds*95,0));
        }
        else if (P.Kind==TEXT("npc") && Distance<120)
        {
            const FRotator Face=(Center-Prop.Component->GetComponentLocation()).Rotation();
            Prop.Component->SetWorldRotation(FMath::RInterpTo(Prop.Component->GetComponentRotation(),FRotator(0,Face.Yaw+180,0),Dt,6));
        }
    }
}
