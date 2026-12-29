#pragma once

#include "CoreMinimal.h"

struct FAstroSession;

namespace AstroStory
{
    void Import(FAstroSession& S);
    void Journal(FAstroSession& S);
    bool Interact(FAstroSession& S, const FString& Id);
    void Scan(FAstroSession& S);
    void Tick(FAstroSession& S, float Dt);
    FString Target(const FAstroSession& S);
    FString Objective(const FAstroSession& S);
    int32 CompletedContracts(const FAstroSession& S);
    bool IsRacing(const FAstroSession& S);
}
