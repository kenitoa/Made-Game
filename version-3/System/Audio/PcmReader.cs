using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

namespace MuWorld.Audio
{
    // Owns the Media Foundation reader and is confined to the decode thread.
    internal sealed class PcmReader : IDisposable
    {
        private const int FirstAudioStream = -3;
        private const int AllStreams = -2;
        private const int MediaSource = -1;
        private const int EndOfStreamFlag = 0x2;
        private const int TypeChangedFlag = 0x20;
        private static Guid majorType = new Guid("48eba18e-f8c9-4687-bf11-0a74c9f96a8f");
        private static Guid subtype = new Guid("f7e34c9a-42e8-4714-b74b-cb29d72c35e5");
        private static Guid audio = new Guid("73647561-0000-0010-8000-00aa00389b71");
        private static Guid pcm = new Guid("00000001-0000-0010-8000-00aa00389b71");
        private static Guid durationAttribute = new Guid("6c990d33-bb8e-477a-8598-0d5d96fcd88a");
        private static Guid timeFormat = Guid.Empty;
        private ISourceReader reader;
        private Stream input;
        private bool started;

        internal IntPtr Format { get; private set; }
        internal int FormatBytes { get; private set; }
        internal int SampleRate { get; private set; }
        internal int FrameBytes { get; private set; }
        internal double DurationSeconds { get; private set; }

        internal PcmReader(string path) : this(path, null) {}

        internal PcmReader(Stream stream) : this(null, stream) {}

        private PcmReader(string path, Stream stream)
        {
            var format = default(IMediaType);
            var selected = default(IMediaType);
            var duration = new PropValue();
            input = stream;
            try
            {
                AudioNative.Check(MFStartup(0x00020070, 0));
                started = true;
                if (input == null)
                {
                    AudioNative.Check(MFCreateSourceReaderFromURL(path, IntPtr.Zero, out reader));
                }
                else
                {
                    IntPtr byteStream;
                    AudioNative.Check(MFCreateMFByteStreamOnStream(new ResourceStream(input), out byteStream));
                    try
                    {
                        AudioNative.Check(MFCreateSourceReaderFromByteStream(byteStream, IntPtr.Zero, out reader));
                    }
                    finally
                    {
                        Marshal.Release(byteStream);
                    }
                }
                AudioNative.Check(reader.SetStreamSelection(AllStreams, false));
                AudioNative.Check(reader.SetStreamSelection(FirstAudioStream, true));
                AudioNative.Check(MFCreateMediaType(out format));
                AudioNative.Check(format.SetGuid(ref majorType, ref audio));
                AudioNative.Check(format.SetGuid(ref subtype, ref pcm));
                AudioNative.Check(reader.SetCurrentMediaType(FirstAudioStream, IntPtr.Zero, format));
                AudioNative.Check(reader.GetCurrentMediaType(FirstAudioStream, out selected));
                IntPtr wave;
                int size;
                AudioNative.Check(MFCreateWaveFormatExFromMFMediaType(selected, out wave, out size, 0));
                Format = wave;
                FormatBytes = size;
                SampleRate = Marshal.ReadInt32(wave, 4);
                FrameBytes = Marshal.ReadInt16(wave, 12);
                if (SampleRate <= 0 || FrameBytes <= 0) throw new InvalidOperationException("PCM 오디오 형식을 확인할 수 없습니다.");
                AudioNative.Check(reader.GetPresentationAttribute(MediaSource, ref durationAttribute, out duration));
                if (duration.Type != 21 || duration.Value <= 0) throw new InvalidOperationException("곡 길이를 확인할 수 없습니다.");
                DurationSeconds = duration.Value / 10000000.0;
            }
            catch
            {
                Dispose();
                throw;
            }
            finally
            {
                PropVariantClear(ref duration);
                AudioNative.Release(selected);
                AudioNative.Release(format);
            }
        }

        internal bool Read(Action<IntPtr, int> accept)
        {
            int stream;
            int flags;
            long time;
            ISample sample;
            AudioNative.Check(reader.ReadSample(FirstAudioStream, 0, out stream, out flags, out time, out sample));
            if (sample != null)
            {
                IMediaBuffer buffer = null;
                try
                {
                    AudioNative.Check(sample.ConvertToContiguousBuffer(out buffer));
                    IntPtr data;
                    int capacity;
                    int length;
                    AudioNative.Check(buffer.Lock(out data, out capacity, out length));
                    try
                    {
                        if (length > 0) accept(data, length);
                    }
                    finally
                    {
                        buffer.Unlock();
                    }
                }
                finally
                {
                    AudioNative.Release(buffer);
                    AudioNative.Release(sample);
                }
            }
            if ((flags & TypeChangedFlag) != 0) throw new InvalidOperationException("곡의 PCM 형식이 재생 도중 바뀌었습니다.");
            return (flags & EndOfStreamFlag) == 0;
        }

        internal void Rewind()
        {
            var start = new PropValue { Type = 20 };
            AudioNative.Check(reader.SetCurrentPosition(ref timeFormat, ref start));
        }

        public void Dispose()
        {
            AudioNative.Release(reader);
            reader = null;
            if (Format != IntPtr.Zero) Marshal.FreeCoTaskMem(Format);
            Format = IntPtr.Zero;
            if (started) MFShutdown();
            started = false;
            if (input != null) input.Dispose();
            input = null;
        }

        [DllImport("mfplat.dll")] private static extern int MFStartup(int version, int flags);
        [DllImport("mfplat.dll")] private static extern int MFShutdown();
        [DllImport("mfplat.dll")] private static extern int MFCreateMediaType(out IMediaType mediaType);
        [DllImport("mfplat.dll")] private static extern int MFCreateMFByteStreamOnStream(IStream stream, out IntPtr byteStream);
        [DllImport("mfplat.dll")] private static extern int MFCreateWaveFormatExFromMFMediaType(IMediaType mediaType, out IntPtr format, out int size, int flags);
        [DllImport("mfreadwrite.dll", CharSet = CharSet.Unicode)] private static extern int MFCreateSourceReaderFromURL(string url, IntPtr attributes, out ISourceReader sourceReader);
        [DllImport("mfreadwrite.dll")] private static extern int MFCreateSourceReaderFromByteStream(IntPtr byteStream, IntPtr attributes, out ISourceReader sourceReader);
        [DllImport("ole32.dll")] private static extern int PropVariantClear(ref PropValue value);

        [StructLayout(LayoutKind.Explicit, Size = 24)]
        private struct PropValue
        {
            [FieldOffset(0)] internal ushort Type;
            [FieldOffset(8)] internal long Value;
        }

        [ComImport, Guid("70ae66f2-c809-4e4f-8915-bdcb406b7993"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface ISourceReader
        {
            void GetStreamSelection();
            [PreserveSig] int SetStreamSelection(int stream, [MarshalAs(UnmanagedType.Bool)] bool selected);
            void GetNativeMediaType();
            [PreserveSig] int GetCurrentMediaType(int stream, out IMediaType type);
            [PreserveSig] int SetCurrentMediaType(int stream, IntPtr reserved, IMediaType type);
            [PreserveSig] int SetCurrentPosition(ref Guid format, ref PropValue position);
            [PreserveSig] int ReadSample(int stream, int control, out int actualStream, out int flags, out long timestamp, out ISample sample);
            void Flush();
            void GetServiceForStream();
            [PreserveSig] int GetPresentationAttribute(int stream, ref Guid key, out PropValue value);
        }

        [ComImport, Guid("44ae0fa8-ea31-4109-8d2e-4cae4997c555"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IMediaType
        {
            // Unused IMFAttributes slots preserve the COM vtable layout.
            void GetItem(); void GetItemType(); void CompareItem(); void Compare();
            void GetUInt32(); void GetUInt64(); void GetDouble(); void GetGuid();
            void GetStringLength(); void GetString(); void GetAllocatedString();
            void GetBlobSize(); void GetBlob(); void GetAllocatedBlob(); void GetUnknown();
            void SetItem(); void DeleteItem(); void DeleteAllItems(); void SetUInt32(); void SetUInt64(); void SetDouble();
            [PreserveSig] int SetGuid(ref Guid key, ref Guid value);
        }

        [ComImport, Guid("c40a00f2-b93a-4d80-ae8c-5a1c634f58e4"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface ISample
        {
            void GetItem(); void GetItemType(); void CompareItem(); void Compare();
            void GetUInt32(); void GetUInt64(); void GetDouble(); void GetGuid();
            void GetStringLength(); void GetString(); void GetAllocatedString();
            void GetBlobSize(); void GetBlob(); void GetAllocatedBlob(); void GetUnknown();
            void SetItem(); void DeleteItem(); void DeleteAllItems(); void SetUInt32(); void SetUInt64(); void SetDouble();
            void SetGuid(); void SetString(); void SetBlob(); void SetUnknown();
            void LockStore(); void UnlockStore(); void GetCount(); void GetItemByIndex(); void CopyAllItems();
            void GetSampleFlags(); void SetSampleFlags(); void GetSampleTime(); void SetSampleTime();
            void GetSampleDuration(); void SetSampleDuration(); void GetBufferCount(); void GetBufferByIndex();
            [PreserveSig] int ConvertToContiguousBuffer(out IMediaBuffer buffer);
        }

        [ComImport, Guid("045fa593-8799-42b8-bc8d-8968c6453507"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IMediaBuffer
        {
            [PreserveSig] int Lock(out IntPtr data, out int maximum, out int current);
            [PreserveSig] int Unlock();
        }

        private sealed class ResourceStream : IStream
        {
            private readonly Stream stream;

            internal ResourceStream(Stream stream) { this.stream = stream; }

            public void Read(byte[] bytes, int count, IntPtr actual)
            {
                var read = stream.Read(bytes, 0, count);
                if (actual != IntPtr.Zero) Marshal.WriteInt32(actual, read);
            }

            public void Seek(long offset, int origin, IntPtr position)
            {
                var next = stream.Seek(offset, (SeekOrigin)origin);
                if (position != IntPtr.Zero) Marshal.WriteInt64(position, next);
            }

            public void Stat(out System.Runtime.InteropServices.ComTypes.STATSTG stat, int flags)
            {
                stat = new System.Runtime.InteropServices.ComTypes.STATSTG { type = 2, cbSize = stream.Length };
                if ((flags & 1) == 0) stat.pwcsName = "track.mp3";
            }

            public void Write(byte[] bytes, int count, IntPtr actual) { throw new NotSupportedException(); }
            public void SetSize(long size) { throw new NotSupportedException(); }
            public void CopyTo(IStream target, long count, IntPtr read, IntPtr written) { throw new NotSupportedException(); }
            public void Commit(int flags) { throw new NotSupportedException(); }
            public void Revert() { throw new NotSupportedException(); }
            public void LockRegion(long offset, long count, int type) { throw new NotSupportedException(); }
            public void UnlockRegion(long offset, long count, int type) { throw new NotSupportedException(); }
            public void Clone(out IStream clone) { throw new NotSupportedException(); }
        }
    }
}
