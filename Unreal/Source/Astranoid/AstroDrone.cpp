#include "AstroDrone.h"
#include "AstroBase.h"
#include "AstroSession.h"

namespace AstroDrone
{
namespace
{
constexpr int32 Rate = 60;
constexpr int32 AimTicks = 90;
constexpr int32 DashTicks = 24;
constexpr int32 VentTicks = 192;
constexpr int32 ShutdownTicks = 27;
const FVector2D Breaker(-6, 6);
const FVector2D Approach(-5.15, 6);

float Facing(const FVector2D& Direction)
{
    return static_cast<float>(FMath::RadiansToDegrees(FMath::Atan2(Direction.X, -Direction.Y)));
}

void Reset(FAstroSession& S)
{
    const float Original = S.Drone.bActive ? S.Drone.EntryYaw : S.Yaw;
    S.Drone = {};
    S.Drone.bActive = true;
    S.Drone.EntryYaw = Original;
    S.Local = FVector2D(0,7);
    S.Speed = S.Yaw = 0;
}

void Leave(FAstroSession& S)
{
    S.Yaw = S.Drone.EntryYaw;
    S.Drone = {};
    S.Local = FVector2D::ZeroVector;
    S.ShowSite(TEXT("field"));
}

void Phase(FAstroDroneState& D, const TCHAR* Name, int32 Ticks)
{
    D.Phase = Name;
    D.PhaseTick = 0;
    D.Remaining = float(Ticks) / Rate;
}

void Aim(FAstroSession& S)
{
    FAstroDroneState& D = S.Drone;
    Phase(D, TEXT("aim"), AimTicks);
    D.From = D.Position;
    const FVector2D Delta = S.Local - D.From;
    const double Length = Delta.Size();
    const FVector2D Direction = Length > .001 ? Delta / Length : FVector2D(0,1);
    D.Target.X = FMath::Clamp(S.Local.X + 2.2 * Direction.X, -7.55, 7.55);
    D.Target.Y = FMath::Clamp(S.Local.Y + 2.2 * Direction.Y, -8.45, 8.45);
    if (FVector2D::DistSquared(D.Target, D.From) < .36) D.Target = -D.From;
    D.Yaw = Facing(D.Target - D.From);
}

void Begin(FAstroSession& S)
{
    Reset(S);
    Aim(S);
}

void Shutdown(FAstroSession& S, int32 Method)
{
    S.Speed = 0;
    S.Drone.Method = Method;
    Phase(S.Drone, TEXT("offline"), ShutdownTicks);
}

void Manual(FAstroSession& S, bool bIsolated = false)
{
    S.Drone.bWalking = false;
    TArray<FAstroChoice> Choices;
    if (!bIsolated)
        Choices.Add({ TEXT("제어 단자 분리"), [&S](){ Manual(S, true); } });
    Choices.Add({ TEXT("주전원 차단"), [&S, bIsolated]()
    {
        if (bIsolated) return Shutdown(S, 3);
        S.Notify(TEXT("보호 잠금 · 제어 단자를 먼저 분리하세요."));
        Manual(S);
    }});
    Choices.Add({ TEXT("취소"), [](){} });
    S.Panel(TEXT("보조 전원반"), bIsolated ? TEXT("제어 단자 분리 완료") :
        TEXT("제어 단자를 분리한 뒤 주전원을 차단하세요. 정비 기록과 부품이 보존됩니다."), MoveTemp(Choices));
}

void UseTool(FAstroSession& S)
{
    FAstroDroneState& D = S.Drone;
    if (D.Phase == TEXT("idle"))
    {
        if (FVector2D::DistSquared(S.Local, Breaker) <= 4) return Manual(S);
        return Begin(S);
    }
    if (D.Phase != TEXT("vent")) return S.Notify(TEXT("돌진이 끝나면 냉각부가 열립니다."));
    if (D.Lock) return;
    const int32 Reach = S.Has(TEXT("calibrated")) ? 11 : 8;
    if (FVector2D::DistSquared(D.Position, S.Local) > Reach*Reach)
        return S.Notify(FString::Printf(TEXT("드론에서 %dm 이내로 접근하세요."), Reach));
    S.Yaw = Facing(D.Position - S.Local);
    D.Lock = 29;
    D.Beam = 12;
    if (++D.Hits == 3) Shutdown(S, 1);
}

void Evacuate(FAstroSession& S)
{
    Reset(S);
    S.Panel(TEXT("입구로 긴급 복귀"), TEXT("돌진에 맞았습니다. 자재와 화물은 모두 안전합니다. 예고선 옆으로 피한 뒤 냉각부를 조준하세요."), {
        { TEXT("다시 도전"), [&S](){ Begin(S); } },
        { TEXT("차단기로 이동"), [&S](){ S.Drone.bWalking = true; } },
        { TEXT("실외로"), [&S](){ Leave(S); } }
    });
}

void Advance(FAstroSession& S, FVector2D Input)
{
    FAstroDroneState& D = S.Drone;
    if (D.Phase == TEXT("offline"))
    {
        ++D.PhaseTick;
        D.Remaining = float(ShutdownTicks - D.PhaseTick) / Rate;
        if (D.Beam) --D.Beam;
        if (D.PhaseTick == ShutdownTicks)
        {
            const int32 Method = D.Method;
            Leave(S);
            AstroBase::FinishRepair(S, Method);
        }
        return;
    }
    if (D.bWalking)
    {
        if (Input.SizeSquared() > .0064) D.bWalking = false;
        else
        {
            Input = Approach - S.Local;
            if (Input.Size() < .13) return Manual(S);
            Input.Normalize();
        }
    }
    if (D.Lock) --D.Lock;
    if (D.Pulse) --D.Pulse;
    if (D.Recovery) --D.Recovery;
    if (D.Beam) --D.Beam;
    const double Speed = D.Evade ? 15. : 6.6;
    if (D.Evade) --D.Evade;
    const double Magnitude = Input.Size();
    S.Speed = static_cast<float>(Speed * FMath::Min(1., Magnitude));
    if (Magnitude > .08)
    {
        S.Yaw = Facing(Input);
        const double Scale = Speed / (Rate * FMath::Max(1., Magnitude));
        S.Local.X = FMath::Clamp(S.Local.X + Input.X * Scale, -8.35, 8.35);
        S.Local.Y = FMath::Clamp(S.Local.Y + Input.Y * Scale, -9.3, 9.3);
    }
    if (D.Phase == TEXT("idle")) return;
    ++D.PhaseTick;
    if (D.Phase == TEXT("aim"))
    {
        D.Remaining = float(AimTicks - D.PhaseTick) / Rate;
        if (D.PhaseTick == AimTicks) Phase(D, TEXT("dash"), DashTicks);
    }
    else if (D.Phase == TEXT("dash"))
    {
        D.Remaining = float(DashTicks - D.PhaseTick) / Rate;
        const FVector2D Previous = D.Position;
        D.Position = D.From + (D.Target - D.From) * (double(D.PhaseTick) / DashTicks);
        // Sweep the entire segment, including the last step near a wall.
        const FVector2D Travel = D.Position - Previous;
        const double Distance2 = Travel.SizeSquared();
        const double Along = Distance2 > 0 ? FMath::Clamp(
            FVector2D::DotProduct(S.Local - Previous, Travel) / Distance2, 0., 1.) : 0.;
        if (FVector2D::DistSquared(S.Local, Previous + Travel * Along) < 1.3 * 1.3)
            return Evacuate(S);
        if (D.PhaseTick == DashTicks) Phase(D, TEXT("vent"), VentTicks);
    }
    else
    {
        D.Remaining = float(VentTicks - D.PhaseTick) / Rate;
        if (D.PhaseTick == VentTicks) Aim(S);
    }
}
}

void Enter(FAstroSession& S, bool bManual)
{
    S.ShowSite(TEXT("yard"));
    Reset(S);
    S.Drone.bWalking = bManual;
}

void Ability(FAstroSession& S, int32 Member)
{
    if (Member == 1)
    {
        S.Drone.Pulse = Rate * (S.Has(TEXT("tuned-danbi")) ? 8 : 6);
        S.Notify(TEXT("유도 펄스 연결 · 냉각부가 열리면 다온으로 송풍하세요."));
    }
    else if (Member == 2 && S.Drone.Pulse && S.Drone.Phase == TEXT("vent"))
    {
        S.Drone.Pulse = 0;
        Shutdown(S, 2);
    }
    else S.Notify(Member == 2 ? TEXT("펄스를 연결한 뒤 냉각부가 열리면 송풍하세요.") :
        TEXT("예고선 밖으로 이동한 뒤 냉각부를 겨냥하세요."));
}

void Step(FAstroSession& S, float Dt, FVector2D Input, bool Use, bool Dodge, bool Skill, bool Exit)
{
    FAstroDroneState& D = S.Drone;
    if (!D.bActive || !S.Title.IsEmpty()) return;
    if (D.Phase != TEXT("offline"))
    {
        if (Exit) return Leave(S);
        if (Use) UseTool(S);
        if (!S.Title.IsEmpty()) return;
        if (Skill) AstroBase::Hotkey(S, 4);
        if (Dodge && !D.Recovery && D.Phase != TEXT("idle") && D.Phase != TEXT("offline"))
        {
            D.Evade = 13;
            D.Recovery = 48;
        }
    }
    // Process edge-triggered actions once, independently of fixed-step catch-up.
    D.Accumulator += FMath::Clamp(Dt, 0.f, .25f) * Rate;
    while (D.Accumulator >= 1 && D.bActive && S.Title.IsEmpty())
    {
        D.Accumulator -= 1;
        Advance(S, Input);
    }
}
}
