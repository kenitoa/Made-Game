using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace MuWorld.Audio
{
    public sealed class TrackPlayback : IDisposable
    {
        private enum Command { Play, Pause, Reset, Volume, Close }

        private readonly string sourcePath;
        private readonly Stream sourceStream;
        private readonly int leadingFrames;
        private readonly double knownDuration;
        private readonly object commandLock = new object();
        private readonly object clockLock = new object();
        private readonly AutoResetEvent commandReady = new AutoResetEvent(false);
        private readonly AutoResetEvent commandComplete = new AutoResetEvent(false);
        private readonly AutoResetEvent refill = new AutoResetEvent(false);
        private readonly Thread worker;
        private volatile Exception error;
        private volatile bool disposed;
        private volatile float volume = 0.8f;
        private Command request;
        private long deadline;
        private bool playing;
        private bool ended;
        private double anchorPosition;
        private double anchorCounter;
        private double writtenSeconds;

        public TrackPlayback(string filePath) : this(ValidatePath(filePath), null, 0, 0) {}

        public TrackPlayback(Stream compressedMp3) : this(compressedMp3, 0, 0) {}

        public TrackPlayback(Stream compressedMp3, int leadingPcmFrames, double durationSeconds)
            : this(null, ValidateStream(compressedMp3), leadingPcmFrames, durationSeconds) {}

        private TrackPlayback(string filePath, Stream stream, int leadingPcmFrames, double durationSeconds)
        {
            if (leadingPcmFrames < 0 || double.IsNaN(durationSeconds) || double.IsInfinity(durationSeconds) || durationSeconds < 0)
                throw new ArgumentOutOfRangeException("durationSeconds", "오디오 트리밍 범위가 잘못되었습니다.");
            sourcePath = filePath;
            sourceStream = stream;
            leadingFrames = leadingPcmFrames;
            knownDuration = durationSeconds;
            worker = new Thread(Render) { IsBackground = true, Name = "MuWorld WASAPI renderer" };
            worker.SetApartmentState(ApartmentState.STA);
            worker.Start();
            commandComplete.WaitOne();
            if (error != null)
            {
                Dispose();
                throw new InvalidOperationException("Windows 오디오 장치를 열 수 없습니다.", error);
            }
        }

        public double DurationSeconds { get; private set; }
        public double OutputLatencySeconds { get; private set; }
        public double EnginePeriodSeconds { get; private set; }
        public Exception Error { get { return error; } }
        public bool IsPlaying { get { lock (clockLock) return playing; } }
        public bool IsEnded { get { lock (clockLock) return ended; } }
        public double PositionSeconds { get { return PositionAt(Stopwatch.GetTimestamp()); } }

        public float Volume
        {
            get { return volume; }
            set
            {
                if (float.IsNaN(value)) throw new ArgumentOutOfRangeException("value");
                volume = Math.Max(0, Math.Min(1, value));
                Send(Command.Volume);
            }
        }

        public double PositionAt(long stopwatchTimestamp)
        {
            lock (clockLock)
            {
                var position = anchorPosition;
                if (playing && anchorPosition > 0)
                    position += stopwatchTimestamp / (double)Stopwatch.Frequency - anchorCounter;
                return Math.Min(writtenSeconds, Math.Max(0, position));
            }
        }

        public void Play() { PlayAt(Stopwatch.GetTimestamp()); }
        public void PlayAt(long stopwatchTimestamp) { Send(Command.Play, stopwatchTimestamp); }
        public void Pause() { Send(Command.Pause); }
        public void Reset() { Send(Command.Reset); }

        private void Send(Command action, long timestamp = 0)
        {
            lock (commandLock)
            {
                if (disposed) throw new ObjectDisposedException("TrackPlayback");
                ThrowIfFailed();
                request = action;
                deadline = timestamp;
                commandReady.Set();
                commandComplete.WaitOne();
                ThrowIfFailed();
            }
        }

        private void ThrowIfFailed()
        {
            if (error != null) throw new InvalidOperationException("오디오 재생을 계속할 수 없습니다.", error);
        }

        private void Render()
        {
            uint task = 0;
            var mmcss = IntPtr.Zero;
            try
            {
                using (var pcm = new QueuedPcm(sourcePath, sourceStream, leadingFrames, knownDuration))
                using (var endpoint = new RenderEndpoint(pcm, refill))
                using (var startTimer = new StartTimer())
                {
                    DurationSeconds = pcm.DurationSeconds;
                    OutputLatencySeconds = endpoint.LatencySeconds;
                    EnginePeriodSeconds = endpoint.EnginePeriodSeconds;
                    endpoint.SetVolume(volume);
                    var handles = new WaitHandle[] { commandReady, refill, startTimer };
                    mmcss = AudioNative.AvSetMmThreadCharacteristics("Pro Audio", ref task);
                    commandComplete.Set();
                    double totalWritten = 0;
                    bool running = false;
                    bool scheduled = false;
                    while (true)
                    {
                        var fired = WaitHandle.WaitAny(handles, running ? 1000 : Timeout.Infinite);
                        endpoint.CheckEndpoint();
                        if (fired == 0)
                        {
                            if (request == Command.Close) return;
                            if (request == Command.Volume) endpoint.SetVolume(volume);
                            if (request == Command.Reset || request == Command.Pause)
                            {
                                startTimer.Cancel();
                                scheduled = false;
                                if (running)
                                {
                                    endpoint.Stop();
                                    CaptureClock(endpoint, totalWritten, false, false);
                                    running = false;
                                }
                                if (request == Command.Reset)
                                {
                                    endpoint.Reset();
                                    pcm.Rewind();
                                    totalWritten = 0;
                                    SetClock(0, 0, totalWritten, false, false);
                                }
                            }
                            if (request == Command.Play && !running && !IsEnded)
                            {
                                var padding = endpoint.Padding();
                                pcm.Prefill(endpoint.BufferBytes);
                                bool unused;
                                totalWritten += endpoint.Fill(pcm, padding, pcm.Available(out unused)) / (double)pcm.Rate;
                                SetClock(anchorPosition, anchorCounter, totalWritten, false, false);
                                var delay = deadline - Stopwatch.GetTimestamp();
                                if (delay <= 0)
                                {
                                    endpoint.Start();
                                    CaptureClock(endpoint, totalWritten, true, false);
                                    running = true;
                                }
                                else
                                {
                                    startTimer.Arm(delay);
                                    scheduled = true;
                                }
                            }
                            commandComplete.Set();
                        }
                        else if (fired == 2 && scheduled)
                        {
                            endpoint.Start();
                            CaptureClock(endpoint, totalWritten, true, false);
                            scheduled = false;
                            running = true;
                        }
                        else if (running)
                        {
                            var padding = endpoint.Padding();
                            bool eof;
                            var buffered = pcm.Available(out eof);
                            if (!eof && buffered == 0 && padding == 0)
                                throw new InvalidOperationException("오디오 버퍼가 비어 재생 타이밍을 유지할 수 없습니다.");
                            totalWritten += endpoint.Fill(pcm, padding, buffered) / (double)pcm.Rate;
                            CaptureClock(endpoint, totalWritten, true, false);
                            if (eof && buffered == 0 && padding == 0 && PositionSeconds >= totalWritten - .002)
                            {
                                endpoint.Stop();
                                SetClock(totalWritten, 0, totalWritten, false, true);
                                running = false;
                            }
                        }
                    }
                }
            }
            catch (Exception failure)
            {
                error = failure;
                lock (clockLock) playing = false;
            }
            finally
            {
                if (mmcss != IntPtr.Zero) AudioNative.AvRevertMmThreadCharacteristics(mmcss);
                commandComplete.Set();
            }
        }

        private void CaptureClock(RenderEndpoint endpoint, double queued, bool running, bool finished)
        {
            double seconds;
            double timestamp;
            if (!endpoint.TryPosition(out seconds, out timestamp))
            {
                lock (clockLock)
                {
                    seconds = anchorPosition;
                    timestamp = anchorCounter;
                }
            }
            SetClock(seconds, timestamp, queued, running, finished);
        }

        private void SetClock(double position, double counter, double queued, bool running, bool finished)
        {
            lock (clockLock)
            {
                anchorPosition = position;
                anchorCounter = counter;
                writtenSeconds = queued;
                playing = running;
                ended = finished;
            }
        }

        public void Dispose()
        {
            lock (commandLock)
            {
                if (disposed) return;
                disposed = true;
                request = Command.Close;
                commandReady.Set();
                worker.Join();
                refill.Dispose();
                commandReady.Dispose();
                commandComplete.Dispose();
            }
        }

        private static string ValidatePath(string path)
        {
            if (string.IsNullOrEmpty(path)) throw new ArgumentException("오디오 파일이 필요합니다.", "path");
            return Path.GetFullPath(path);
        }

        private static Stream ValidateStream(Stream stream)
        {
            if (stream == null) throw new ArgumentNullException("stream");
            if (!stream.CanRead || !stream.CanSeek) throw new ArgumentException("읽기와 탐색이 가능한 오디오 스트림이 필요합니다.", "stream");
            return stream;
        }

        private sealed class StartTimer : WaitHandle
        {
            internal StartTimer()
            {
                const int highResolution = 2;
                const int timerAccess = 0x001f0003;
                var handle = CreateWaitableTimerEx(IntPtr.Zero, null, highResolution, timerAccess);
                if (handle.IsInvalid)
                {
                    handle.Dispose();
                    handle = CreateWaitableTimerEx(IntPtr.Zero, null, 0, timerAccess);
                }
                if (handle.IsInvalid)
                {
                    handle.Dispose();
                    throw new InvalidOperationException("재생 예약 타이머를 만들 수 없습니다.");
                }
                SafeWaitHandle = handle;
            }

            internal void Arm(long stopwatchTicks)
            {
                var relativeTime = -(long)Math.Max(1, Math.Round(stopwatchTicks * (10000000.0 / Stopwatch.Frequency)));
                if (!SetWaitableTimer(SafeWaitHandle, ref relativeTime, 0, IntPtr.Zero, IntPtr.Zero, false))
                    throw new InvalidOperationException("오디오 재생을 예약할 수 없습니다.");
            }

            internal void Cancel() { CancelWaitableTimer(SafeWaitHandle); }

            [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
            private static extern SafeWaitHandle CreateWaitableTimerEx(IntPtr attributes, string name, int flags, int desiredAccess);

            [DllImport("kernel32.dll", SetLastError = true)]
            private static extern bool SetWaitableTimer(SafeWaitHandle timer, ref long due, int period, IntPtr callback, IntPtr argument, [MarshalAs(UnmanagedType.Bool)] bool resume);

            [DllImport("kernel32.dll")]
            private static extern bool CancelWaitableTimer(SafeWaitHandle timer);
        }
    }
}
