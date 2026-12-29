#pragma once

#include "CoreMinimal.h"

class UAudioComponent;
class USoundWaveProcedural;

struct FAstroAudio
{
    void Update(UObject* Context, double Time, float MusicLevel);
    void Cue(UObject* Context, const FString& Name, float Level);
    void Stop();

private:
    struct FVoice
    {
        int32 Frame, Attack, Duration;
        float Peak, Decay, Gain, Level;
        double Sine, Cosine, SinDelta, CosDelta;
        bool bMusic;
    };

    TArray<FVoice, TInlineAllocator<16>> Voices;
    TWeakObjectPtr<USoundWaveProcedural> Wave;
    TWeakObjectPtr<UAudioComponent> Output;
    double NextNote = -1;
    double ReleaseAt = -1;
    int32 Note = 0;
    float MusicGain = 0;

    void Tone(double Frequency, float Seconds, float Amplitude, float Delay, bool bMusic, float Level);
    void Mix(USoundWaveProcedural& Sound, float MusicLevel);
};
