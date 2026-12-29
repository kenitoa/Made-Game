#pragma once

#include "CoreMinimal.h"

struct FAstroSession;

namespace AstroDrone
{
    void Enter(FAstroSession& S, bool bManual);
    void Step(FAstroSession& S, float Dt, FVector2D Input, bool Use, bool Dodge, bool Skill, bool Exit);
    void Ability(FAstroSession& S, int32 Member);
}
