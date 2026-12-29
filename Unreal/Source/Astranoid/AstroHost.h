#pragma once

#include "CoreMinimal.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformMisc.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"

// The hosting process supplies both values. Browser input and imported game
// data never participate in filesystem path selection.
namespace AstroHost
{
inline const FString& Profile()
{
    static const FString Directory = FPlatformMisc::GetEnvironmentVariable(TEXT("ASTRANOID_PROFILE_DIR"));
    return Directory;
}

inline const FString& Run()
{
    static const FString Token = FPlatformMisc::GetEnvironmentVariable(TEXT("ASTRANOID_RUN"));
    return Token;
}

inline bool Web()
{
    return !Profile().IsEmpty() || FParse::Param(FCommandLine::Get(),TEXT("AstroWeb"));
}

inline bool Active()
{
    if (Profile().IsEmpty() || FPaths::IsRelative(Profile()) || Run().Len()!=48) return false;
    for (const TCHAR C:Run()) if (!FChar::IsHexDigit(C)) return false;
    const FString File=Profile() / (Run()+TEXT(".active"));
    const FDateTime Written=IFileManager::Get().GetTimeStamp(*File);
    return Written!=FDateTime::MinValue() && (FDateTime::UtcNow()-Written).GetTotalSeconds()<90;
}
}
