using System;
using System.Runtime.InteropServices;

namespace MuWorld.Audio
{
    internal static class AudioNative
    {
        internal const int Shared = 0;
        internal const uint EventCallback = 0x00040000;
        internal const uint NoPersist = 0x00080000;
        internal const uint AutoConvert = 0x80000000;
        internal const uint HighQuality = 0x08000000;
        internal const uint Silent = 2;
        internal const int Render = 0;
        internal const int Multimedia = 1;

        internal static void Check(int result)
        {
            if (result < 0) Marshal.ThrowExceptionForHR(result);
        }

        internal static void Release(object value)
        {
            if (value != null) Marshal.ReleaseComObject(value);
        }

        [DllImport("avrt.dll", CharSet = CharSet.Unicode)]
        internal static extern IntPtr AvSetMmThreadCharacteristics(string category, ref uint taskIndex);

        [DllImport("avrt.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        internal static extern bool AvRevertMmThreadCharacteristics(IntPtr handle);

        [ComImport, Guid("bcde0395-e52f-467c-8e3d-c4579291692e")]
        internal class DeviceEnumerator {}

        [ComImport, Guid("a95664d2-9614-4f35-a746-de8db63617e6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        internal interface IDeviceEnumerator
        {
            void EnumAudioEndpoints();
            [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IDevice endpoint);
            void GetDevice();
            [PreserveSig] int RegisterEndpointNotificationCallback(IEndpointNotification callback);
            [PreserveSig] int UnregisterEndpointNotificationCallback(IEndpointNotification callback);
        }

        [ComImport, Guid("d666063f-1587-4e43-81f1-b948e807363f"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        internal interface IDevice
        {
            [PreserveSig] int Activate(ref Guid iid, int context, IntPtr activation, [MarshalAs(UnmanagedType.IUnknown)] out object client);
            void OpenPropertyStore();
            [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        }

        [ComImport, Guid("1cb9ad4c-dbfa-4c32-b178-c2f568a703b2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        internal interface IAudioClient
        {
            [PreserveSig] int Initialize(int shareMode, uint flags, long duration, long periodicity, IntPtr format, IntPtr sessionGuid);
            [PreserveSig] int GetBufferSize(out uint frames);
            [PreserveSig] int GetStreamLatency(out long time);
            [PreserveSig] int GetCurrentPadding(out uint frames);
            [PreserveSig] int IsFormatSupported(int shareMode, IntPtr format, out IntPtr closest);
            void GetMixFormat();
            [PreserveSig] int GetDevicePeriod(out long standard, out long minimum);
            [PreserveSig] int Start();
            [PreserveSig] int Stop();
            [PreserveSig] int Reset();
            [PreserveSig] int SetEventHandle(IntPtr handle);
            [PreserveSig] int GetService(ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object service);
        }

        [ComImport, Guid("7ed4ee07-8e67-4cd4-8c1a-2b7a5987ad42"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        internal interface IAudioClient3
        {
            void Initialize(); void GetBufferSize(); void GetStreamLatency(); void GetCurrentPadding();
            void IsFormatSupported(); void GetMixFormat(); void GetDevicePeriod(); void Start(); void Stop(); void Reset();
            void SetEventHandle(); void GetService();
            void IsOffloadCapable(); void SetClientProperties(); void GetBufferSizeLimits();
            [PreserveSig] int GetSharedModeEnginePeriod(IntPtr format, out uint standard, out uint fundamental, out uint minimum, out uint maximum);
            void GetCurrentSharedModeEnginePeriod();
            [PreserveSig] int InitializeSharedAudioStream(uint flags, uint period, IntPtr format, IntPtr sessionGuid);
        }

        [ComImport, Guid("f294acfc-3146-4483-a7bf-addca7c260e2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        internal interface IAudioRenderClient
        {
            [PreserveSig] int GetBuffer(uint frames, out IntPtr data);
            [PreserveSig] int ReleaseBuffer(uint frames, uint flags);
        }

        [ComImport, Guid("cd63314f-3fba-4a1b-812c-ef96358728e7"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        internal interface IAudioClock
        {
            [PreserveSig] int GetFrequency(out ulong frequency);
            [PreserveSig] int GetPosition(out ulong position, out ulong qpcTime100ns);
        }

        [ComImport, Guid("87ce5498-68d6-44e5-9215-6da47ef883d8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        internal interface ISimpleAudioVolume
        {
            [PreserveSig] int SetMasterVolume(float volume, IntPtr context);
        }
    }

    [ComVisible(true), Guid("7991eec9-7e89-4d85-8390-6c703cec60c0"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IEndpointNotification
    {
        [PreserveSig] int OnDeviceStateChanged([MarshalAs(UnmanagedType.LPWStr)] string id, uint state);
        [PreserveSig] int OnDeviceAdded([MarshalAs(UnmanagedType.LPWStr)] string id);
        [PreserveSig] int OnDeviceRemoved([MarshalAs(UnmanagedType.LPWStr)] string id);
        [PreserveSig] int OnDefaultDeviceChanged(int flow, int role, [MarshalAs(UnmanagedType.LPWStr)] string id);
        [PreserveSig] int OnPropertyValueChanged([MarshalAs(UnmanagedType.LPWStr)] string id, EndpointPropertyKey key);
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct EndpointPropertyKey
    {
        public Guid Format;
        public uint Property;
    }
}
