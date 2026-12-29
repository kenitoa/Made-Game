#include "AstroAudio.h"

#include "Components/AudioComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundWaveProcedural.h"

namespace
{
constexpr int32 SampleRate = 24000;
constexpr int32 BlockSize = 1024;
constexpr int32 BlockBytes = BlockSize * sizeof(int16);
// Original score and oscillator envelopes from src/sound.ts.
constexpr double Chord[] = {130.81, 196, 246.94, 293.66, 110, 164.81, 220, 261.63};
}

void FAstroAudio::Tone(double Frequency, float Seconds, float Amplitude, float Delay, bool bMusic, float Level)
{
    if (Voices.Num() >= 16) return;
    const int32 Attack = FMath::RoundToInt(SampleRate * FMath::Min(Seconds / 4.f, 1.2f));
    const int32 Duration = FMath::RoundToInt(SampleRate * Seconds);
    const float Decay = FMath::Pow(.0001f / Amplitude, 1.f / (Duration - Attack));
    const double Step = 2 * UE_DOUBLE_PI * Frequency / SampleRate;
    Voices.Add({-FMath::RoundToInt(Delay * SampleRate), Attack, Duration, Amplitude, Decay, 0, Level,
        0., 1., FMath::Sin(Step), FMath::Cos(Step), bMusic});
}

void FAstroAudio::Cue(UObject* Context, const FString& Name, float Level)
{
    if (!Context || Level <= 0) return;
    auto Play = [this, Level](double Hz, float Duration, float Gain, float Delay = 0)
    {
        Tone(Hz, Duration, Gain, Delay, false, Level);
    };
    if (Name == TEXT("press")) Play(760, .105f, .09f);
    else if (Name == TEXT("warning"))
    {
        Play(483, .18f, .12f);
        Play(645, .16f, .10f, .15f);
    }
    else if (Name == TEXT("relay"))
    {
        Play(160, .08f, .24f);
        Play(1190, .045f, .08f, .06f);
        Play(96, .9f, .15f, .09f);
    }
    else if (Name == TEXT("metal") || Name == TEXT("soil"))
    {
        Play(Name == TEXT("metal") ? 118 : 79, .134f, .085f);
        if (Name == TEXT("metal")) Play(460, .18f, .025f, .02f);
    }
    else if (Name == TEXT("record"))
    {
        Play(554, .38f, .14f);
        Play(830, .55f, .10f, .115f);
    }
    else if (Name == TEXT("travel"))
    {
        Play(82, 1.2f, .22f);
        Play(164, 1.4f, .11f, .13f);
    }
}

void FAstroAudio::Mix(USoundWaveProcedural& Sound, float MusicLevel)
{
    int16 PCM[BlockSize];
    const float Smoothing = 1.f - FMath::Exp(-1.f / (.012f * SampleRate));
    for (int32 Frame = 0; Frame < BlockSize; ++Frame)
    {
        MusicGain += (MusicLevel - MusicGain) * Smoothing;
        float Sum = 0;
        for (int32 I = Voices.Num() - 1; I >= 0; --I)
        {
            FVoice& V = Voices[I];
            const int32 Age = V.Frame++;
            if (Age < 0) continue;
            if (Age >= V.Duration + SampleRate/100 || (V.bMusic && MusicLevel == 0 && MusicGain < .0001f))
            {
                Voices.RemoveAtSwap(I, 1, EAllowShrinking::No);
                continue;
            }
            if (Age <= V.Attack) V.Gain = V.Peak * Age / V.Attack;
            else if (Age <= V.Duration) V.Gain *= V.Decay;
            Sum += static_cast<float>(V.Sine) * V.Gain * (V.bMusic ? MusicGain : V.Level);
            // Advance the sine oscillator without a trigonometric call per sample.
            const double Sine = V.Sine * V.CosDelta + V.Cosine * V.SinDelta;
            V.Cosine = V.Cosine * V.CosDelta - V.Sine * V.SinDelta;
            V.Sine = Sine;
        }
        PCM[Frame] = static_cast<int16>(FMath::Clamp(Sum * .38f, -1.f, 1.f) * 32767.f);
    }
    Sound.QueueAudio(reinterpret_cast<const uint8*>(PCM), BlockBytes);
}

void FAstroAudio::Update(UObject* Context, double Time, float MusicLevel)
{
    if (!Context) return;
    if (NextNote < 0 || Time < NextNote - 1.9) NextNote = Time + 1.9;
    if (Time >= NextNote)
    {
        if (MusicLevel > 0) Tone(Chord[Note], 5, .07f, 0, true, 1.f);
        Note = (Note + 1) % UE_ARRAY_COUNT(Chord);
        NextNote += 1.9;
        if (NextNote <= Time) NextNote = Time + 1.9;
    }

    USoundWaveProcedural* Sound = Wave.Get();
    UAudioComponent* Player = Output.Get();
    if (Voices.IsEmpty())
    {
        if (Player && (!Sound || Sound->GetAvailableAudioByteCount() == 0))
        {
            // The mixer consumes blocks before the output device plays them.
            if (ReleaseAt < 0) ReleaseAt = Time + .15;
            if (Time < ReleaseAt) return;
            Player->Stop();
            Output.Reset();
            Wave.Reset();
        }
        return;
    }

    ReleaseAt = -1;
    const bool bStart = !Sound || !Player;
    if (bStart)
    {
        Sound = NewObject<USoundWaveProcedural>();
        Sound->SetSampleRate(SampleRate, false);
        Sound->NumChannels = 1;
        Sound->Duration = INDEFINITELY_LOOPING_DURATION;
        Sound->bLooping = false;
    }
    // Keep two small blocks queued. A stalled game thread never builds up
    // a backlog of obsolete audio or schedules several missed notes at once.
    const int32 Queued = Sound->GetAvailableAudioByteCount();
    if (Queued < BlockBytes) Mix(*Sound, MusicLevel);
    if (Queued < BlockBytes * 2 && !Voices.IsEmpty()) Mix(*Sound, MusicLevel);
    if (bStart)
    {
        Output = UGameplayStatics::SpawnSound2D(Context, Sound);
        if (Output.IsValid()) Wave = Sound;
        else Voices.Reset();
    }
}

void FAstroAudio::Stop()
{
    if (UAudioComponent* Player = Output.Get()) Player->Stop();
    Output.Reset();
    Wave.Reset();
    Voices.Reset();
    NextNote = -1;
    ReleaseAt = -1;
    Note = 0;
    MusicGain = 0;
}
