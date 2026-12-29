#pragma once

#include "CoreMinimal.h"
#include "Commandlets/Commandlet.h"
#include "AstroBakeCommandlet.generated.h"

UCLASS()
class UAstroBakeCommandlet : public UCommandlet
{
    GENERATED_BODY()
public:
    UAstroBakeCommandlet();
    virtual int32 Main(const FString& Params) override;
};
