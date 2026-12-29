using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace MuWorld.Audio
{
    internal sealed class RenderEndpoint : IDisposable
    {
        private AudioNative.IAudioClient client;
        private AudioNative.IAudioRenderClient renderer;
        private AudioNative.IAudioClock clock;
        private AudioNative.ISimpleAudioVolume level;
        private AudioNative.IDeviceEnumerator enumerator;
        private EndpointNotification notification;
        private ulong clockFrequency;
        private readonly uint bufferFrames;
        private readonly int frameBytes;

        internal double LatencySeconds { get; private set; }
        internal double EnginePeriodSeconds { get; private set; }
        internal int BufferBytes { get { return checked((int)bufferFrames * frameBytes); } }

        internal RenderEndpoint(QueuedPcm pcm, EventWaitHandle refill)
        {
            frameBytes = pcm.FrameBytes;
            enumerator = (AudioNative.IDeviceEnumerator)new AudioNative.DeviceEnumerator();
            AudioNative.IDevice endpoint = null;
            var fixedFormat = default(GCHandle);
            try
            {
                AudioNative.Check(enumerator.GetDefaultAudioEndpoint(AudioNative.Render, AudioNative.Multimedia, out endpoint));
                string id;
                AudioNative.Check(endpoint.GetId(out id));
                var listener = new EndpointNotification(id, refill);
                AudioNative.Check(enumerator.RegisterEndpointNotificationCallback(listener));
                notification = listener;
                ConfirmDefaultEndpoint(id);
                client = Activate(endpoint);
                fixedFormat = GCHandle.Alloc(pcm.Format, GCHandleType.Pinned);
                var format = fixedFormat.AddrOfPinnedObject();
                uint period;
                if (TryLowLatency(client, format, pcm.Rate, out period))
                {
                    EnginePeriodSeconds = period / (double)pcm.Rate;
                }
                else
                {
                    AudioNative.Release(client);
                    client = null;
                    client = Activate(endpoint);
                    AudioNative.Check(client.Initialize(AudioNative.Shared, AudioNative.EventCallback | AudioNative.AutoConvert | AudioNative.HighQuality | AudioNative.NoPersist, 0, 0, format, IntPtr.Zero));
                    long enginePeriod;
                    long minimum;
                    AudioNative.Check(client.GetDevicePeriod(out enginePeriod, out minimum));
                    EnginePeriodSeconds = enginePeriod / 10000000.0;
                }
                AudioNative.Check(client.GetBufferSize(out bufferFrames));
                long latency;
                AudioNative.Check(client.GetStreamLatency(out latency));
                LatencySeconds = latency / 10000000.0;
                AudioNative.Check(client.SetEventHandle(refill.SafeWaitHandle.DangerousGetHandle()));
                renderer = GetService<AudioNative.IAudioRenderClient>();
                clock = GetService<AudioNative.IAudioClock>();
                AudioNative.Check(clock.GetFrequency(out clockFrequency));
                level = GetService<AudioNative.ISimpleAudioVolume>();
            }
            catch
            {
                Dispose();
                throw;
            }
            finally
            {
                if (fixedFormat.IsAllocated) fixedFormat.Free();
                AudioNative.Release(endpoint);
            }
        }

        private void ConfirmDefaultEndpoint(string expected)
        {
            AudioNative.IDevice current;
            AudioNative.Check(enumerator.GetDefaultAudioEndpoint(AudioNative.Render, AudioNative.Multimedia, out current));
            try
            {
                string id;
                AudioNative.Check(current.GetId(out id));
                if (!string.Equals(expected, id, StringComparison.Ordinal)) throw DeviceChanged();
            }
            finally
            {
                AudioNative.Release(current);
            }
        }

        internal void CheckEndpoint()
        {
            if (notification.Changed) throw DeviceChanged();
        }

        private static InvalidOperationException DeviceChanged()
        {
            return new InvalidOperationException("기본 오디오 출력 장치가 바뀌었습니다. 새 장치로 곡을 다시 시작하세요.");
        }

        private static AudioNative.IAudioClient Activate(AudioNative.IDevice endpoint)
        {
            const int inProcess = 1;
            var iid = typeof(AudioNative.IAudioClient).GUID;
            object native;
            AudioNative.Check(endpoint.Activate(ref iid, inProcess, IntPtr.Zero, out native));
            return (AudioNative.IAudioClient)native;
        }

        private static bool TryLowLatency(AudioNative.IAudioClient client, IntPtr format, int rate, out uint actualPeriod)
        {
            actualPeriod = 0;
            var lowLatency = client as AudioNative.IAudioClient3;
            if (lowLatency == null) return false;
            uint standard;
            uint fundamental;
            uint minimum;
            uint maximum;
            if (lowLatency.GetSharedModeEnginePeriod(format, out standard, out fundamental, out minimum, out maximum) < 0 || fundamental == 0) return false;

            // A period near 5 ms balances latency and callback load when the driver allows it.
            var balanced = (uint)Math.Ceiling(rate * .005 / fundamental) * fundamental;
            var requested = Math.Max(minimum, Math.Min(maximum, balanced));
            if (lowLatency.InitializeSharedAudioStream(AudioNative.EventCallback, requested, format, IntPtr.Zero) < 0) return false;
            actualPeriod = requested;
            return true;
        }

        private T GetService<T>() where T : class
        {
            var iid = typeof(T).GUID;
            object value;
            AudioNative.Check(client.GetService(ref iid, out value));
            return (T)value;
        }

        internal uint Padding()
        {
            uint padding;
            AudioNative.Check(client.GetCurrentPadding(out padding));
            return padding;
        }

        internal int Fill(QueuedPcm pcm, uint padding, int bytes)
        {
            var frames = Math.Min(bufferFrames - padding, (uint)(bytes / frameBytes));
            if (frames == 0) return 0;
            IntPtr memory;
            AudioNative.Check(renderer.GetBuffer(frames, out memory));
            var success = false;
            try
            {
                pcm.CopyTo(memory, checked((int)frames * frameBytes));
                success = true;
            }
            finally
            {
                AudioNative.Check(renderer.ReleaseBuffer(frames, success ? 0 : AudioNative.Silent));
            }
            return (int)frames;
        }

        internal void SetVolume(float volume) { AudioNative.Check(level.SetMasterVolume(volume, IntPtr.Zero)); }
        internal void Start()
        {
            CheckEndpoint();
            AudioNative.Check(client.Start());
        }
        internal void Stop() { AudioNative.Check(client.Stop()); }
        internal void Reset() { AudioNative.Check(client.Reset()); }

        internal bool TryPosition(out double seconds, out double counterSeconds)
        {
            ulong position;
            ulong time;
            var result = clock.GetPosition(out position, out time);
            AudioNative.Check(result);
            seconds = position / (double)clockFrequency;
            counterSeconds = time / 10000000.0;
            return result == 0;
        }

        public void Dispose()
        {
            if (client != null) client.Stop();
            if (notification != null) enumerator.UnregisterEndpointNotificationCallback(notification);
            AudioNative.Release(level);
            AudioNative.Release(clock);
            AudioNative.Release(renderer);
            AudioNative.Release(client);
            AudioNative.Release(enumerator);
            level = null;
            clock = null;
            renderer = null;
            client = null;
            enumerator = null;
            notification = null;
        }

        [ComVisible(true), ClassInterface(ClassInterfaceType.None)]
        internal sealed class EndpointNotification : IEndpointNotification
        {
            private readonly string assigned;
            private readonly EventWaitHandle wake;
            internal volatile bool Changed;

            internal EndpointNotification(string assigned, EventWaitHandle wake)
            {
                this.assigned = assigned;
                this.wake = wake;
            }

            public int OnDeviceStateChanged(string id, uint state)
            {
                if ((state & 1) == 0 && string.Equals(id, assigned, StringComparison.Ordinal)) Signal();
                return 0;
            }

            public int OnDeviceAdded(string id) { return 0; }

            public int OnDeviceRemoved(string id)
            {
                if (string.Equals(id, assigned, StringComparison.Ordinal)) Signal();
                return 0;
            }

            public int OnDefaultDeviceChanged(int flow, int role, string id)
            {
                if (flow == AudioNative.Render && role == AudioNative.Multimedia && !string.Equals(id, assigned, StringComparison.Ordinal)) Signal();
                return 0;
            }

            public int OnPropertyValueChanged(string id, EndpointPropertyKey key) { return 0; }

            private void Signal()
            {
                Changed = true;
                // The OS callback only wakes the WASAPI worker, which owns stream disposal.
                wake.Set();
            }
        }
    }
}
