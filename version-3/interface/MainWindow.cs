using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using MuWorld.Audio;
using MuWorld.Controls;
using MuWorld.Rhythm;

namespace MuWorld
{
    internal sealed partial class MainWindow : Window
    {
        private enum Screen { Home, Songs, Records, Peer, Settings, Play, Result }

        private readonly Preferences preferences = Preferences.Load();
        private readonly Grid host = new Grid();
        private readonly TextBlock globalNotice = Theme.Label("", 12, Theme.Pink);
        private readonly Button songsTab = Theme.Button("곡 선택");
        private readonly Button peerTab = Theme.Button("P2P 대전");
        private readonly Button settingsTab = Theme.Button("설정");
        private StageBackdrop backdrop;
        private StackPanel navTabs;
        private TextBlock headerTitle;
        private ImageSource trackCover;
        private Screen screen;
        private int screenVersion;
        private int playbackRequest;
        private TrackPlayback audio;
        private Task<TrackPlayback> pendingAudio;
        private bool closing;
        private bool preview;
        private const int Mp3LeadFrames = 577;
        private const int CaptionColorAttribute = 35;
        private const int CaptionTextColorAttribute = 36;

        internal MainWindow()
        {
            Title = "MuWorld";
            Icon = LoadBrandIcon();
            Width = 1160;
            Height = 780;
            MinWidth = 820;
            MinHeight = 620;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            Background = Theme.Background;
            Foreground = Theme.Text;
            FontFamily = new FontFamily("Segoe UI, Malgun Gothic");
            UseLayoutRounding = true;
            TextOptions.SetTextFormattingMode(this, TextFormattingMode.Display);
            ResizeMode = ResizeMode.CanResize;
            Content = BuildShell();
            SourceInitialized += StyleWindowFrame;
            PreviewKeyDown += HandleKeyDown;
            PreviewKeyUp += HandleKeyUp;
            Deactivated += LostFocusDuringPlay;
            Activated += delegate { RefreshBackdrop(); };
            Deactivated += delegate { RefreshBackdrop(); };
            StateChanged += delegate { RefreshBackdrop(); };
            Closed += CloseResources;
            ShowHome();
        }

        private void StyleWindowFrame(object sender, EventArgs args)
        {
            if (SystemParameters.HighContrast) return;
            var handle = new WindowInteropHelper(this).Handle;
            // DWM COLORREF is stored as 0x00BBGGRR. Older Windows keeps the native colors.
            uint caption = 0x00150D0B, captionText = 0x00F8EEF0;
            DwmSetWindowAttribute(handle, CaptionColorAttribute, ref caption, sizeof(uint));
            DwmSetWindowAttribute(handle, CaptionTextColorAttribute, ref captionText, sizeof(uint));
        }

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref uint value, int size);

        private static ImageSource LoadBrandIcon()
        {
            // Read the Explorer icon from the executable for the window and header.
            IntPtr handle;
            ExtractIconEx(Assembly.GetExecutingAssembly().Location, 0, out handle, IntPtr.Zero, 1);
            if (handle == IntPtr.Zero) return null;
            try
            {
                var image = Imaging.CreateBitmapSourceFromHIcon(handle, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions());
                image.Freeze();
                return image;
            }
            finally { DestroyIcon(handle); }
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern uint ExtractIconEx(string fileName, int index, out IntPtr largeIcon, IntPtr smallIcon, uint count);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool DestroyIcon(IntPtr icon);

        private FrameworkElement BuildShell()
        {
            var shell = new Grid { Background = Theme.Background };
            shell.RowDefinitions.Add(new RowDefinition { Height = new GridLength(62) });
            shell.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            shell.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            backdrop = new StageBackdrop(PlaybackForBackdrop);
            Grid.SetRowSpan(backdrop, 3);
            shell.Children.Add(backdrop);
            var header = new Grid { Margin = new Thickness(24, 0, 24, 0) };
            header.ColumnDefinitions.Add(new ColumnDefinition());
            header.ColumnDefinitions.Add(new ColumnDefinition());
            header.ColumnDefinitions.Add(new ColumnDefinition());
            var mark = new Image { Source = Icon, Width = 32, Height = 32,
                VerticalAlignment = VerticalAlignment.Center };
            var home = Theme.Button("메인 메뉴");
            home.Content = mark;
            home.MinWidth = 42;
            home.Padding = new Thickness(0);
            home.HorizontalAlignment = HorizontalAlignment.Left;
            home.Background = Brushes.Transparent;
            home.BorderBrush = Brushes.Transparent;
            home.Click += delegate { ShowHome(); };
            System.Windows.Automation.AutomationProperties.SetName(home, "메인 메뉴");
            header.Children.Add(home);
            headerTitle = Wordmark(28);
            Grid.SetColumn(headerTitle, 1);
            header.Children.Add(headerTitle);
            navTabs = Buttons(songsTab, peerTab, settingsTab);
            navTabs.VerticalAlignment = VerticalAlignment.Center;
            navTabs.HorizontalAlignment = HorizontalAlignment.Right;
            Grid.SetColumn(navTabs, 2);
            header.Children.Add(navTabs);
            var top = new Border { Child = header, BorderThickness = new Thickness(0, 0, 0, 1),
                BorderBrush = Theme.Line };
            shell.Children.Add(top);
            Grid.SetRow(host, 1);
            shell.Children.Add(host);
            globalNotice.Margin = new Thickness(26, 0, 26, 10);
            globalNotice.Visibility = Visibility.Collapsed;
            Grid.SetRow(globalNotice, 2);
            shell.Children.Add(globalNotice);
            songsTab.Click += delegate { ShowSongs(); };
            peerTab.Click += delegate { ShowPeer(); };
            settingsTab.Click += delegate { ShowSettings(); };
            return shell;
        }

        private double PlaybackForBackdrop()
        {
            if (audio == null || (!preview && (run == null || run.Paused))) return double.NaN;
            return audio.PositionSeconds;
        }

        private void RefreshBackdrop()
        {
            if (backdrop != null) backdrop.SetMotion(!closing && IsActive && WindowState != WindowState.Minimized
                && EffectsEnabled);
        }

        private static TextBlock Wordmark(double size)
        {
            var title = Theme.Label("M u W o r l d", size);
            title.FontFamily = new FontFamily("Segoe UI Light, Segoe UI");
            title.FontWeight = FontWeights.Light;
            title.TextWrapping = TextWrapping.NoWrap;
            title.TextAlignment = TextAlignment.Center;
            System.Windows.Automation.AutomationProperties.SetName(title, "MuWorld");
            return title;
        }

        private ImageSource TrackCover()
        {
            if (trackCover != null) return trackCover;
            using (var stream = OpenResource("PrismCover.jpg"))
            {
                if (stream == null) return null;
                var bitmap = BitmapFrame.Create(stream, BitmapCreateOptions.PreservePixelFormat, BitmapCacheOption.OnLoad);
                bitmap.Freeze();
                trackCover = bitmap;
                return trackCover;
            }
        }

        private static StackPanel Buttons(params Button[] buttons)
        {
            var row = new StackPanel { Orientation = Orientation.Horizontal };
            for (int i = 0; i < buttons.Length; i++)
            {
                if (i != 0) buttons[i].Margin = new Thickness(8, 0, 0, 0);
                row.Children.Add(buttons[i]);
            }
            return row;
        }

        private void SetScreen(Screen next, FrameworkElement element, bool scroll = true)
        {
            screen = next;
            screenVersion++;
            host.Children.Clear();
            element.Margin = new Thickness(24, 18, 24, 18);
            if (scroll)
                host.Children.Add(new ScrollViewer { Content = element,
                    VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                    HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled });
            else host.Children.Add(element);
            headerTitle.Visibility = next == Screen.Home ? Visibility.Hidden : Visibility.Visible;
            navTabs.Visibility = next == Screen.Home ? Visibility.Hidden : Visibility.Visible;
            SetTab(songsTab, next == Screen.Songs);
            SetTab(peerTab, next == Screen.Peer);
            SetTab(settingsTab, next == Screen.Settings);
            if (next != Screen.Songs)
            {
                samplePlay = null;
                songStart = null;
                chartPreview = null;
                songWaveform = null;
                changeSongMode = null;
            }
            Notice(null);
        }

        private static void SetTab(Button tab, bool active)
        {
            Theme.Select(tab, active);
            if (!active) tab.Background = Brushes.Transparent;
        }

        private void Notice(string message)
        {
            globalNotice.Text = message ?? "";
            globalNotice.Visibility = message == null ? Visibility.Collapsed : Visibility.Visible;
        }

        private void SavePreferences()
        {
            if (!preferences.Save()) Notice("설정을 저장할 수 없습니다.");
        }

        private void LeaveScreen()
        {
            StopCalibration();
            StopPerformance();
            StopPeer();
        }

        private static string Mode(int lanes) { return lanes == 4 ? "4K NORMAL" : "6K HARD"; }

        private async Task TogglePreview(Button button)
        {
            if (preview)
            {
                StopPerformance();
                ResetPreviewSurface();
                return;
            }
            int version = screenVersion;
            int request = ++playbackRequest;
            button.IsEnabled = false;
            button.Content = "불러오는 중";
            var playback = await EnsureAudio();
            button.IsEnabled = true;
            button.Content = "미리 듣기";
            if (playback == null || version != screenVersion || request != playbackRequest) return;
            try
            {
                playback.Reset();
                playback.Volume = preferences.Volume / 100f;
                playback.Play();
                preview = true;
                previewButton = button;
                AttachFrames();
                button.Content = "미리 듣기 중지";
            }
            catch (Exception error) { AudioFailure(error); }
        }

        private async Task<TrackPlayback> EnsureAudio()
        {
            if (audio != null && audio.Error == null) return audio;
            if (audio != null) { audio.Dispose(); audio = null; }
            if (pendingAudio == null)
                pendingAudio = Task.Run(() => new TrackPlayback(OpenResource("PrismBreak.mp3"), Mp3LeadFrames, Chart.Duration));
            var loading = pendingAudio;
            try
            {
                var playback = await loading;
                if (closing)
                {
                    if (pendingAudio == loading) playback.Dispose();
                    return null;
                }
                audio = playback;
                return audio;
            }
            catch (Exception error)
            {
                if (!closing) AudioFailure(error);
                return null;
            }
            finally { if (pendingAudio == loading) pendingAudio = null; }
        }

        private void AudioFailure(Exception error)
        {
            Notice("오디오 출력 장치를 사용할 수 없습니다. 장치를 확인한 뒤 다시 시작하세요.");
            Trace.TraceError(error.ToString());
        }

        private void CloseResources(object sender, EventArgs e)
        {
            closing = true;
            RefreshBackdrop();
            LeaveScreen();
            if (audio != null) audio.Dispose();
            var loading = pendingAudio;
            pendingAudio = null;
            if (loading != null) loading.ContinueWith(task =>
            {
                if (task.Status == TaskStatus.RanToCompletion) task.Result.Dispose();
            }, TaskScheduler.Default);
        }

        private static Stream OpenResource(string name)
        {
            return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        }

    }
}
