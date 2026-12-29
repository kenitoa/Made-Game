#include "AstroGame.h"
#include "AstroStory.h"
#include "CanvasItem.h"
#include "Engine/Canvas.h"
#include "Engine/Texture2D.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "Rendering/SlateRenderer.h"
#include "Styling/CoreStyle.h"

namespace
{
const FLinearColor Ink(.005f,.013f,.033f,.93f);
const FLinearColor PanelBlue(.022f,.055f,.10f,.97f);
const FLinearColor Ice(.23f,.81f,.90f);
const FLinearColor Pale(.64f,.78f,.9f);
const FLinearColor Amber(1.f,.51f,.15f);
const FLinearColor Snow(.94f,.98f,1.f);

const TCHAR* ZoneName(const FString& Zone)
{
    if (Zone==TEXT("H")) return TEXT("중앙 거주 링");
    if (Zone==TEXT("S")) return TEXT("태양광 능선");
    if (Zone==TEXT("R")) return TEXT("정비 격납구");
    return TEXT("분화구 관측구");
}

void Wrap(const FString& Body,TArray<FString>& Result)
{
    Result.Reset();
    int32 Start=0, LastSpace=0;
    float Width=0;
    for (int32 I=0; I<Body.Len(); ++I)
    {
        const TCHAR C=Body[I];
        if (C==' ') LastSpace=I;
        Width+=C<128?.59f:1.f;
        if (C!='\n' && Width<29) continue;
        const bool AtSpace=C!='\n' && I-LastSpace<10 && LastSpace>Start;
        const int32 End=AtSpace ? LastSpace : I;
        Result.Add(Body.Mid(Start,End-Start));
        Start=End+int32(AtSpace || C=='\n');
        I=Start-1;
        Width=0;
    }
    if (Start<Body.Len()) Result.Add(Body.Mid(Start));
}
}

void AAstroHUD::Rect(float X,float Y,float W,float H,FLinearColor Color)
{
    DrawRect(Color,Left+X*Scale,Top+Y*Scale,W*Scale,H*Scale);
}

void AAstroHUD::Text(const FString& Value,float X,float Y,float Size,FLinearColor Color,float MaxWidth)
{
    if (Value.IsEmpty()) return;
    const FSlateFontInfo Font=FCoreStyle::GetDefaultFontStyle(Size>=20 ? TEXT("Bold") : TEXT("Regular"),FMath::Max(9,FMath::RoundToInt32(Size*Scale*.76f)));
    FCanvasTextItem Item(FVector2D(Left+X*Scale,Top+Y*Scale),FText::FromString(Value),Font,Color);
    if (MaxWidth>0)
    {
        const auto Measure=FSlateApplication::Get().GetRenderer()->GetFontMeasureService();
        const double Width=Measure->Measure(Value,Font).X;
        if (Width>MaxWidth*Scale) Item.Scale=FVector2D(MaxWidth*Scale/Width);
    }
    Canvas->DrawItem(Item);
}

void AAstroHUD::Button(const FString& Caption,FKey Key,float X,float Y,float Width,int32 Choice,bool bPrimary)
{
    const FVector2D Min(Left+X*Scale,Top+Y*Scale);
    const FBox2D Bounds(Min,Min+FVector2D(Width*Scale,54*Scale));
    const bool Highlight=Choice!=INDEX_NONE && Choice==Pilot->Selected;
    const bool Hover=!Pilot->bTouch && Bounds.IsInside(Pilot->Pointer);
    const bool Active=Highlight || Hover || bPrimary;
    Pilot->Hits.Add({Bounds,Key,Choice});
    Rect(X,Y,Width,54,Active ? (bPrimary?Amber:Ice) : PanelBlue);
    if (Highlight) Rect(X-8,Y,4,54,Ice);
    Text(Caption,X+17,Y+13,21,Active ? Ink : Snow,Width-34);
}

void AAstroHUD::DrawMap(bool Mini)
{
    if (!Atlas) Atlas=LoadObject<UTexture2D>(nullptr,TEXT("/Game/Astro/Art_Atlas.Art_Atlas"));
    const auto& S=Pilot->S;
    const float X=Mini ? 40 : 112, Y=Mini ? 154 : 146, Width=Mini ? 168 : 560;
    const float Radius=Mini ? 33 : Pilot->ChartRadius;
    const double Limit=FAstroWorld::Extent-Radius;
    FVector2D Center=Mini ? S.Position : Pilot->ChartCenter;
    Center.X=FMath::Clamp(Center.X,-Limit,Limit);
    Center.Y=FMath::Clamp(Center.Y,-Limit,Limit);
    const FVector2D Origin=Center-FVector2D(Radius,Radius);
    const float Factor=Width/(2*Radius);
    const float Span=2*FAstroWorld::Extent;
    const FVector2D Corner(Left+X*Scale,Top+Y*Scale);
    const FBox2D Bounds(Corner,Corner+FVector2D(Width*Scale,Width*Scale));
    if (Mini)
    {
        Rect(X-4,Y-4,Width+8,Width+8,Ink);
        Pilot->Hits.Add({Bounds,EKeys::M,INDEX_NONE});
    }
    else
    {
        Pilot->ChartBounds=Bounds;
        Rect(70,84,644,740,Ink);
        Text(TEXT("북쪽   ↑     ·     드래그로 이동"),X,103,18,Ice);
        Text(FString::Printf(TEXT("%d m"),FMath::RoundToInt32(2*Radius)),X+475,103,18,Snow);
        Button(TEXT("−"),EKeys::Subtract,112,746,64);
        Button(TEXT("+"),EKeys::Add,184,746,64);
        Button(TEXT("전체"),EKeys::Home,256,746,103);
        Button(TEXT("내 위치 F"),EKeys::F,367,746,140);
        if (Pilot->Goal) Button(TEXT("목표 T"),EKeys::T,515,746,157);
    }
    if (Atlas)
    {
        DrawTexture(Atlas,Corner.X,Corner.Y,Width*Scale,Width*Scale,
            .5+Origin.X/Span,.5+Origin.Y/Span,2*Radius/Span,2*Radius/Span,FLinearColor(.48f,.62f,.72f));
    }
    auto Project=[&](FVector2D P)
    {
        return FVector2D(X,Y)+(P-Origin)*Factor;
    };
    auto Inside=[&](FVector2D P)
    {
        return P.X>X+4 && P.X<X+Width-4 && P.Y>Y+4 && P.Y<Y+Width-4;
    };
    for (const auto& P:S.Points)
    {
        const FVector2D Pos=Project(P.Position);
        if (!Inside(Pos)) continue;
        if (P.Kind==TEXT("facility"))
        {
            const float R=FMath::Max(1.f,P.Radius*Factor*.73f);
            const float L=FMath::Max(X,float(Pos.X)-R), T=FMath::Max(Y,float(Pos.Y)-R);
            Rect(L,T,FMath::Min(X+Width,float(Pos.X)+R)-L,FMath::Min(Y+Width,float(Pos.Y)+R)-T,PanelBlue);
        }
        else if (P.Kind==TEXT("npc")) Rect(Pos.X-3,Pos.Y-3,6,6,Snow);
        else if (P.Kind==TEXT("construction") && S.Available(P)) Rect(Pos.X-3,Pos.Y-3,6,6,Ice);
    }
    if (Mini) Text(TEXT("N"),X+9,Y+4,16,Snow);
    else
    {
        Text(TEXT("흰색  승무원      청록  설비      주황  목표"),X,712,17,Pale);
        auto Zone=[&](FVector2D P,const TCHAR* Name)
        {
            const auto At=Project(P);
            if (At.X<X+45 || At.X>X+Width-45 || At.Y<Y+20 || At.Y>Y+Width-20) return;
            Rect(At.X-42,At.Y-16,84,32,Ink);
            Text(Name,At.X-30,At.Y-13,18,Snow,66);
        };
        Zone(FVector2D(0,-107),TEXT("관측구"));
        Zone(FVector2D(-112,4),TEXT("능선"));
        Zone(FVector2D(108,4),TEXT("격납구"));
        Zone(FVector2D(0,50),TEXT("거주 링"));
    }
    if (Pilot->Goal)
    {
        const auto At=Project(Pilot->Goal->Position);
        if (Inside(At))
        {
            Rect(At.X-7,At.Y-7,14,14,Ink);
            Rect(At.X-5,At.Y-5,10,10,Amber);
        }
    }
    const auto At=Project(S.Position);
    if (!Inside(At)) return;
    const float Angle=FMath::DegreesToRadians(S.Yaw);
    const FVector2D Head=At+FVector2D(FMath::Sin(Angle),-FMath::Cos(Angle))*14;
    DrawLine(Left+At.X*Scale,Top+At.Y*Scale,Left+Head.X*Scale,Top+Head.Y*Scale,Snow,3*Scale);
    Rect(At.X-7,At.Y-7,14,14,Ink);
    Rect(At.X-5,At.Y-5,10,10,Ice);
    if (!Mini) Text(TEXT("나"),At.X+11,At.Y-12,18,Snow);
}

void AAstroHUD::DrawPanel()
{
    const auto& S=Pilot->S;
    if (S.MenuRevision!=LastMenu)
    {
        LastMenu=S.MenuRevision;
        Wrap(S.Body,Lines);
        Illustration=nullptr;
        static const TPair<FString,FString> Artwork[]={
            {TEXT("서린의 탐사 수첩"),TEXT("handbook")},{TEXT("탐사 일지"),TEXT("journal")},
            {TEXT("서린 ·"),TEXT("serin")},{TEXT("가람 ·"),TEXT("garam")},
            {TEXT("단비 ·"),TEXT("danbi")},{TEXT("소명 ·"),TEXT("somyeong")},
            {TEXT("관측창"),TEXT("H")},{TEXT("능선 전망대"),TEXT("S")},
            {TEXT("격납고 관제창"),TEXT("R")},{TEXT("음영분지 전망대"),TEXT("O")}
        };
        for (const auto& Pair:Artwork)
        {
            if (!S.Title.StartsWith(Pair.Key)) continue;
            const FString Path=TEXT("/Game/Astro/Art_")+Pair.Value+TEXT(".Art_")+Pair.Value;
            Illustration=LoadObject<UTexture2D>(nullptr,*Path);
            break;
        }
    }
    const bool Map=S.Title==TEXT("기지 지도");
    const bool Side=Map || S.Site!=TEXT("field") || Illustration!=nullptr;
    if (Illustration)
    {
        const float Ratio=float(Illustration->GetSizeX())/FMath::Max(1,Illustration->GetSizeY());
        const float W=FMath::Min(725.f,735.f*Ratio);
        const float H=W/Ratio;
        Rect(0,0,1600,900,FLinearColor(.002f,.006f,.018f,.62f));
        DrawTexture(Illustration,Left+(415-W*.5f)*Scale,Top+(450-H*.5f)*Scale,W*Scale,H*Scale,0,0,1,1);
    }
    if (!Side) Rect(-Left/Scale,-Top/Scale,Canvas->SizeX/Scale,Canvas->SizeY/Scale,FLinearColor(.003f,.01f,.025f,.49f));
    if (Map) DrawMap();
    const float X=Side?826.f:440.f;
    const float Step=FMath::Min(30.f,234.f/FMath::Max(1,Lines.Num()));
    const float Height=135+Lines.Num()*Step+S.Choices.Num()*61;
    const float OriginalScale=Scale;
    const float OriginalTop=Top;
    if (Height>860)
    {
        Scale*=860/Height;
        Top+=(OriginalScale-Scale)*450;
        Left+=(OriginalScale-Scale)*(X+360);
    }
    const float Offset=S.bReducedMotion ? 0.f : FMath::Max(0.f,1.f-float(S.RealTime-S.PanelTime)*7)*12.f;
    const float Y=(900-Height)*.5f+Offset;
    Rect(X,Y,720,Height,Ink);
    Rect(X,Y,78,4,Amber);
    Text(S.Title,X+34,Y+22,31,Snow,530);
    Button(TEXT("닫기"),EKeys::Escape,X+602,Y+14,88);
    float Row=Y+84;
    for (const FString& Line:Lines)
    {
        Text(Line,X+34,Row,FMath::Min(21.f,Step*.82f),Pale,652);
        Row+=Step;
    }
    Row+=16;
    for (int32 I=0; I<S.Choices.Num(); ++I)
    {
        Button(S.Choices[I].Label,FKey(),X+34,Row,652,I);
        Row+=61;
    }
    Left-=(OriginalScale-Scale)*(X+360);
    Top=OriginalTop;
    Scale=OriginalScale;
}

void AAstroHUD::DrawField()
{
    const auto& S=Pilot->S;
    const bool Room=!S.Interior.IsEmpty();
    if (S.Drone.bActive)
    {
        const auto& D=S.Drone;
        const bool Idle=D.Phase==TEXT("idle");
        const TCHAR* State=D.Phase==TEXT("aim") ? TEXT("예고선에서 벗어나세요") :
            D.Phase==TEXT("dash") ? TEXT("돌진") : D.Phase==TEXT("vent") ? TEXT("냉각부 열림 · E로 제압") :
            Idle ? TEXT("수동 차단기 · 왼쪽 아래") : TEXT("동력 차단");
        Rect(34,35,480,104,Ink);
        Text(FString::Printf(TEXT("폐정비장    냉각부  %d / 3"),D.Hits),54,49,23,Snow);
        Text(Idle ? FString(State) : FString::Printf(TEXT("%s   %.1f초"),State,D.Remaining),54,89,21,Ice);
        if (D.Phase==TEXT("offline")) return;
        Button(TEXT("실외로"),EKeys::Escape,1418,35,124);
        if (S.Has(TEXT("b02")))
        {
            const int32 Member=S.Count(TEXT("member"));
            if (S.Has(TEXT("joined-danbi"))) Button(TEXT("단비 2"),EKeys::Two,39,729,116,INDEX_NONE,Member==1);
            if (S.Has(TEXT("joined-daon"))) Button(TEXT("다온 3"),EKeys::Three,165,729,116,INDEX_NONE,Member==2);
            if (!Idle) Button(TEXT("기술 C"),EKeys::C,39,794,116);
            if (D.Pulse) Text(FString::Printf(TEXT("펄스 %.1f초"),D.Pulse/60.),172,807,19,Ice);
        }
        if (!Idle)
        {
            Button(D.Recovery ? TEXT("회복 중") : TEXT("회피"),EKeys::SpaceBar,1200,794,114);
            if (D.Recovery) Rect(1200,848,114*D.Recovery/48.f,4,Ice);
            if (D.Lock) Rect(1326,848,216*D.Lock/29.f,4,Amber);
        }
        const bool Breaker=FVector2D::DistSquared(S.Local,FVector2D(-6,6))<=4;
        Button(Idle ? (Breaker?TEXT("수동 차단 E"):TEXT("제압 시작 E")):TEXT("정비 도구 E"),EKeys::E,1326,794,216,INDEX_NONE,true);
        return;
    }
    if (S.Site==TEXT("tour"))
    {
        Button(TEXT("건축으로 돌아가기"),EKeys::Escape,36,36,248);
        return;
    }
    const auto* Goal=Pilot->Goal;
    if (Room)
    {
        Button(TEXT("기지로 나가기"),EKeys::Escape,36,36,194);
        Text(TEXT("왼쪽  설비 점검     중앙  기록 단말     오른쪽  조명"),44,110,20,Snow);
    }
    else
    {
        Rect(36,32,490,104,Ink);
        Text(ZoneName(S.Zone),55,43,22,Snow);
        const TCHAR* Shifts[]={TEXT("준비"),TEXT("점검"),TEXT("회수"),TEXT("휴식")};
        Text(FString(Shifts[int32(S.Seconds/240)%4])+TEXT(" 교대"),401,46,17,Ice);
        Button(TEXT("T   ")+Pilot->Objective,EKeys::T,36,82,490,INDEX_NONE,true);
        DrawMap(true);
        Button(TEXT("지도 M"),EKeys::M,1050,32,116);
        Button(TEXT("일지 J"),EKeys::J,1176,32,116);
        Button(TEXT("기지 K"),EKeys::K,1302,32,116);
        Button(TEXT("메뉴"),EKeys::Escape,1428,32,124);
        if (S.Has(TEXT("b01"))) Button(TEXT("내 부지 B"),EKeys::B,1428,96,124);
        if (Goal)
        {
            const float Distance=float(FVector2D::Distance(S.Position,Goal->Position));
            FVector2D Screen;
            const FVector World(-Goal->Position.Y,Goal->Position.X,Pilot->Nav.Ground(Goal->Position)+2.7);
            const bool Visible=Pilot->ProjectWorldLocationToScreen(World*100,Screen,true);
            float X=Visible?float((Screen.X-Left)/Scale):800.f;
            float Y=Visible?float((Screen.Y-Top)/Scale):193.f;
            if (!Visible)
            {
                const auto D=Goal->Position-S.Position;
                X=FMath::Sin(FMath::Atan2(D.X,-D.Y)-FMath::DegreesToRadians(double(S.Yaw)))>0 ? 1500 : 100;
            }
            X=FMath::Clamp(X,93.f,1507.f);
            Y=FMath::Clamp(Y,188.f,659.f);
            if (X<272 && Y<355) X=272;
            if (Distance>Goal->Radius)
            {
                Rect(X-46,Y-21,92,42,Ink);
                Text(FString::Printf(TEXT("%d m"),FMath::RoundToInt32(Distance)),X-28,Y-15,21,Amber,65);
                Rect(X-4,Y+23,8,8,Amber);
            }
        }
        Rect(36,799,328,66,Ink);
        Text(FString::Printf(TEXT("추진력   %d"),FMath::RoundToInt32(S.Energy)),52,807,18,Snow);
        Rect(52,842,296,6,PanelBlue);
        Rect(52,842,2.96f*S.Energy,6,Ice);
        const bool Charging=Pilot->ScanAge<Pilot->ScanInterval() && !AstroStory::IsRacing(S);
        Button(Charging?TEXT("충전 중"):TEXT("탐색 Q"),EKeys::Q,1252,801,126);
        Button(S.Grounded?TEXT("점프"):S.Gliding?TEXT("날개 접기"):TEXT("활공"),EKeys::SpaceBar,1390,801,162);
        if (S.Has(TEXT("b02")))
        {
            const TCHAR* Names[]={TEXT("아스트라"),TEXT("단비"),TEXT("다온")};
            const FKey Keys[]={EKeys::One,EKeys::Two,EKeys::Three};
            for (int32 I=0; I<3; ++I)
            {
                if (I==1 && !S.Has(TEXT("joined-danbi"))) continue;
                if (I==2 && !S.Has(TEXT("joined-daon"))) continue;
                Button(Names[I],Keys[I],36+I*112,733,106,INDEX_NONE,S.Count(TEXT("member"))==I);
            }
            Button(TEXT("기술 C"),EKeys::C,1252,735,126);
            Button(TEXT("휴대식 G"),EKeys::G,1390,735,162);
        }
    }
    if (!Pilot->Prompt.IsEmpty())
        Button(TEXT("E   ")+Pilot->Prompt,EKeys::E,610,713,380,INDEX_NONE,true);
    if (Pilot->bTouch && !Pilot->Stick.IsNearlyZero())
    {
        const auto Base=(Pilot->StickOrigin-FVector2D(Left,Top))/Scale;
        Rect(float(Base.X)-44,float(Base.Y)-44,88,88,Ink);
        Rect(float(Base.X+Pilot->Stick.X*36)-15,float(Base.Y+Pilot->Stick.Y*36)-15,30,30,Ice);
    }
}

void AAstroHUD::DrawHUD()
{
    Super::DrawHUD();
    Pilot=Cast<AAstroController>(GetOwningPlayerController());
    if (!Canvas || !Pilot || Canvas->SizeX<=0 || Canvas->SizeY<=0) return;
    Scale=FMath::Min(Canvas->SizeX/1600.f,Canvas->SizeY/900.f);
    Left=(Canvas->SizeX-1600*Scale)*.5f;
    Top=(Canvas->SizeY-900*Scale)*.5f;
    Pilot->Hits.Reset();
    if (!Pilot->bReady)
    {
        Text(TEXT("기지 데이터를 불러오지 못했습니다. npm run unreal:build 실행 결과를 확인하세요."),240,432,27,Amber);
        return;
    }
    const auto& S=Pilot->S;
    if (S.Title.IsEmpty()) DrawField();
    else DrawPanel();
    if (S.RealTime<S.ToastEnd)
    {
        Rect(406,825,788,54,Ink);
        Text(S.Toast,428,837,21,Ice,745);
    }
}
