using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using MuWorld.Audio;

namespace MuWorld.Tests
{
    internal static class AudioTests
    {
        [STAThread]
        private static int Main(string[] args)
        {
            if (args.Length != 1)
            {
                Console.Error.WriteLine("Usage: AudioTests <prism-break.mp3>");
                return 1;
            }
            try
            {
                DeviceNotification();
                using (var audio = new TrackPlayback(File.OpenRead(args[0]), 577, 66))
                {
                    audio.Volume = 0;
                    Check(audio.DurationSeconds == 66, "Unexpected duration");
                    Check(audio.EnginePeriodSeconds > 0, "Missing audio engine period");
                    var target = Stopwatch.GetTimestamp() + Stopwatch.Frequency / 2;
                    audio.PlayAt(target);
                    Check(!audio.IsPlaying && audio.PositionSeconds == 0, "Audio started before the scheduled time");
                    WaitUntil(audio, player => player.PositionSeconds > .08);
                    Check(Stopwatch.GetTimestamp() >= target, "Playback started before its schedule");
                    Check(audio.IsPlaying && !audio.IsEnded, "Unexpected playing state");
                    var now = Stopwatch.GetTimestamp();
                    var elapsed = audio.PositionAt(now) - audio.PositionAt(now - Stopwatch.Frequency / 100);
                    Check(Math.Abs(elapsed - .01) < .001, "Historical QPC position mapping drifted");

                    audio.Pause();
                    var stoppedAt = audio.PositionSeconds;
                    Thread.Sleep(80);
                    Check(!audio.IsPlaying && stoppedAt == audio.PositionSeconds, "Clock advanced during pause");
                    audio.Play();
                    WaitUntil(audio, player => player.PositionSeconds > stoppedAt + .08);
                    audio.Reset();
                    Check(!audio.IsPlaying && !audio.IsEnded && audio.PositionSeconds == 0, "Reset did not clear playback state");
                    audio.Play();
                    WaitUntil(audio, player => player.PositionSeconds > .08);
                    Check(audio.PositionSeconds < stoppedAt + .06, "Restart resumed the old clock");
                    Console.WriteLine("Native audio clock, scheduled start, pause, resume and reset passed. Engine period {0:F2} ms.", audio.EnginePeriodSeconds * 1000);
                }
                return 0;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(error);
                return 1;
            }
        }

        private static void DeviceNotification()
        {
            using (var wake = new AutoResetEvent(false))
            {
                var listener = new RenderEndpoint.EndpointNotification("active-device", wake);
                listener.OnDefaultDeviceChanged(AudioNative.Render, AudioNative.Multimedia, "active-device");
                Check(!listener.Changed && !wake.WaitOne(0), "Identical default endpoint interrupted playback");
                listener.OnDefaultDeviceChanged(AudioNative.Render, AudioNative.Multimedia, "replacement-device");
                Check(listener.Changed && wake.WaitOne(0), "Replacement endpoint did not invalidate playback");
            }
        }

        private static void WaitUntil(TrackPlayback audio, Func<TrackPlayback, bool> ready)
        {
            var elapsed = Stopwatch.StartNew();
            while (!ready(audio) && audio.Error == null && elapsed.Elapsed.TotalSeconds < 3) Thread.Sleep(4);
            if (audio.Error != null) throw audio.Error;
            Check(ready(audio), "The native audio device clock did not advance");
        }

        private static void Check(bool success, string message)
        {
            if (!success) throw new InvalidOperationException(message);
        }
    }
}
