using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace MuWorld.Audio
{
    // Decoding and media management stay off the WASAPI render thread.
    internal sealed class QueuedPcm : IDisposable
    {
        private readonly object gate = new object();
        private readonly Thread worker;
        private readonly string filePath;
        private readonly Stream resource;
        private readonly int leadFrames;
        private readonly double knownDuration;
        private byte[] data;
        private int head;
        private int count;
        private int version;
        private int decodeVersion;
        private int leadingBytes;
        private long remainingBytes;
        private bool initialized;
        private bool done;
        private bool disposed;
        private Exception error;

        internal byte[] Format { get; private set; }
        internal int Rate { get; private set; }
        internal int FrameBytes { get; private set; }
        internal double DurationSeconds { get; private set; }

        internal QueuedPcm(string filePath, Stream resource, int leadingFrames, double duration)
        {
            this.filePath = filePath;
            this.resource = resource;
            leadFrames = leadingFrames;
            knownDuration = duration;
            worker = new Thread(Decode) { IsBackground = true, Name = "MuWorld MP3 decoder" };
            worker.SetApartmentState(ApartmentState.MTA);
            worker.Start();
            try
            {
                lock (gate)
                {
                    while (!initialized && error == null) Monitor.Wait(gate);
                    ThrowIfFailed();
                }
            }
            catch
            {
                Dispose();
                throw;
            }
        }

        internal void Prefill(int minimum)
        {
            lock (gate)
            {
                var wanted = Math.Min(minimum, data.Length);
                while (count < wanted && !done && error == null && !disposed) Monitor.Wait(gate);
                ThrowIfFailed();
            }
        }

        internal int Available(out bool endOfStream)
        {
            lock (gate)
            {
                ThrowIfFailed();
                endOfStream = done;
                return count;
            }
        }

        internal void CopyTo(IntPtr target, int bytes)
        {
            lock (gate)
            {
                var contiguous = Math.Min(bytes, data.Length - head);
                Marshal.Copy(data, head, target, contiguous);
                if (contiguous < bytes) Marshal.Copy(data, 0, IntPtr.Add(target, contiguous), bytes - contiguous);
                head = (head + bytes) % data.Length;
                count -= bytes;
                Monitor.Pulse(gate);
            }
        }

        internal void Rewind()
        {
            lock (gate)
            {
                ThrowIfFailed();
                head = 0;
                count = 0;
                done = false;
                version++;
                Monitor.PulseAll(gate);
            }
        }

        private void Decode()
        {
            try
            {
                using (var reader = resource == null ? new PcmReader(filePath) : new PcmReader(resource))
                {
                    lock (gate)
                    {
                        Format = new byte[reader.FormatBytes];
                        Marshal.Copy(reader.Format, Format, 0, Format.Length);
                        Rate = reader.SampleRate;
                        FrameBytes = reader.FrameBytes;
                        DurationSeconds = knownDuration > 0 ? knownDuration : Math.Max(0, reader.DurationSeconds - leadFrames / (double)Rate);
                        data = new byte[checked((Rate / 2) * FrameBytes)];
                        initialized = true;
                        Monitor.PulseAll(gate);
                    }

                    var add = new Action<IntPtr, int>(Append);
                    while (!IsDisposed())
                    {
                        leadingBytes = checked(leadFrames * FrameBytes);
                        remainingBytes = knownDuration > 0 ? checked((long)Math.Round(knownDuration * Rate) * FrameBytes) : long.MaxValue;
                        while (ShouldDecode() && reader.Read(add)) { }
                        lock (gate)
                        {
                            if (version == decodeVersion)
                            {
                                done = true;
                                Monitor.PulseAll(gate);
                            }
                            while (version == decodeVersion && !disposed) Monitor.Wait(gate);
                            if (disposed) break;
                            decodeVersion = version;
                        }
                        reader.Rewind();
                    }
                }
            }
            catch (Exception failure)
            {
                lock (gate)
                {
                    error = failure;
                    Monitor.PulseAll(gate);
                }
            }
        }

        private void Append(IntPtr source, int length)
        {
            if (length % FrameBytes != 0) throw new InvalidDataException("PCM 프레임이 잘렸습니다.");
            var skipped = Math.Min(leadingBytes, length);
            leadingBytes -= skipped;
            var offset = skipped;
            var end = offset + (int)Math.Min(length - offset, remainingBytes);
            while (offset < end)
            {
                lock (gate)
                {
                    while (count == data.Length && !disposed && version == decodeVersion) Monitor.Wait(gate);
                    if (disposed || version != decodeVersion) return;
                    var tail = (head + count) % data.Length;
                    var bytes = Math.Min(end - offset, Math.Min(data.Length - count, data.Length - tail));
                    Marshal.Copy(IntPtr.Add(source, offset), data, tail, bytes);
                    count += bytes;
                    offset += bytes;
                    remainingBytes -= bytes;
                    Monitor.PulseAll(gate);
                }
            }
        }

        private bool ShouldDecode()
        {
            lock (gate) return !disposed && version == decodeVersion && remainingBytes > 0;
        }

        private bool IsDisposed()
        {
            lock (gate) return disposed;
        }

        private void ThrowIfFailed()
        {
            if (error != null) throw new InvalidOperationException("오디오를 디코딩할 수 없습니다.", error);
        }

        public void Dispose()
        {
            lock (gate)
            {
                disposed = true;
                Monitor.PulseAll(gate);
            }
            worker.Join();
        }
    }
}
