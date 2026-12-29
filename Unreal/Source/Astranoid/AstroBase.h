#pragma once

#include "CoreMinimal.h"

struct FAstroSession;

namespace AstroBase
{
    void Menu(FAstroSession& S);
    bool Interact(FAstroSession& S, const FString& Id);
    void Tick(FAstroSession& S, float Dt);
    void Home(FAstroSession& S);
    void Hotkey(FAstroSession& S, int32 Key);
    bool Grant(FAstroSession& S, int32 Index);
    void FinishRepair(FAstroSession& S, int32 Method);
    bool Active(const FAstroSession& S, const FString& Kind);
    TPair<FString, FString> NextGoal(const FAstroSession& S);
}
