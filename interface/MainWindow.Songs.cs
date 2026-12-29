using System;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using MuWorld.Controls;
using MuWorld.Rhythm;

namespace MuWorld
{
    internal sealed partial class MainWindow
    {
        private const double PreviewStillTime = 0.47;
        private readonly bool[] previewKeys = new bool[6];
        private Button samplePlay;
        private Button songStart;
        private HighwayView chartPreview;
        private WaveformView songWaveform;
        private Action<int> changeSongMode;

        private bool EffectsEnabled { get { return !preferences.ReduceEffects && SystemParameters.ClientAreaAnimation; } }

        private void ShowHome()
        {
            LeaveScreen();
            var menu = new StackPanel { Width = 464, VerticalAlignment = VerticalAlignment.Center,
                HorizontalAlignment = HorizontalAlignment.Center, Margin = new Thickness(0, 0, 0, 35) };
            var title = Wordmark(75);
            menu.Children.Add(title);
            var modes = Theme.Label("4K  /  6K", 13, Theme.Muted);
            modes.FontFamily = Theme.MonoFont;
            modes.TextAlignment = TextAlignment.Center;
            modes.Margin = new Thickness(0, 6, 0, 35);
            menu.Children.Add(modes);
            var play = Theme.Button("▶   플레이", true);
            play.IsDefault = true;
            play.Height = 54;
            play.Width = 244;
            play.HorizontalAlignment = HorizontalAlignment.Center;
            play.FontSize = 17;
            play.Click += delegate { ShowSongs(); };
            menu.Children.Add(play);
            var actions = new UniformGrid { Rows = 1, Margin = new Thickness(49, 22, 49, 0) };
            AddHomeAction(actions, "최고 기록", ShowRecords);
            AddHomeAction(actions, "P2P 대전", ShowPeer);
            AddHomeAction(actions, "설정", ShowSettings);
            menu.Children.Add(actions);
            SetScreen(Screen.Home, menu, false);
            Keyboard.Focus(this);
        }

        private static void AddHomeAction(Panel menu, string caption, Action action)
        {
            var button = Theme.Button(caption);
            button.Background = Brushes.Transparent;
            button.BorderBrush = Brushes.Transparent;
            button.Foreground = Theme.Muted;
            button.Click += delegate { action(); };
            menu.Children.Add(button);
        }

        private void ShowRecords()
        {
            LeaveScreen();
            var body = new StackPanel { MaxWidth = 760 };
            body.Children.Add(Theme.Display("최고 기록", 30));
            foreach (int lanes in new[] { 4, 6 })
            {
                var current = preferences.Best(lanes);
                var previous = preferences.LegacyBest(lanes);
                var details = new DockPanel();
                var score = Theme.Label(current == null ? "현재 채보 기록 없음" : RecordText(current), 14, Theme.Muted);
                DockPanel.SetDock(score, Dock.Right);
                details.Children.Add(score);
                details.Children.Add(Theme.Display(Mode(lanes), 19));
                var entries = new StackPanel();
                entries.Children.Add(details);
                if (previous != null)
                {
                    var earlier = Theme.Label("이전 채보   /   " + RecordText(previous), 12, Theme.Muted);
                    earlier.HorizontalAlignment = HorizontalAlignment.Right;
                    earlier.Margin = new Thickness(0, 6, 0, 0);
                    entries.Children.Add(earlier);
                }
                var card = Theme.Card(entries);
                card.Margin = new Thickness(0, 12, 0, 0);
                body.Children.Add(card);
            }
            var back = Theme.Button("← 메인 메뉴");
            back.HorizontalAlignment = HorizontalAlignment.Left;
            back.Margin = new Thickness(0, 17, 0, 0);
            back.Click += delegate { ShowHome(); };
            body.Children.Add(back);
            SetScreen(Screen.Records, body);
        }

        private static string RecordText(Preferences.Record record)
        {
            return record.Score.ToString("D7") + "   /   " + record.Accuracy.ToString("0.00") +
                "%   /   " + record.Combo + " 콤보";
        }

        private void ShowSongs()
        {
            LeaveScreen();
            var layout = new StackPanel { MaxWidth = 1050 };
            var pageTitle = Theme.Display("곡 선택", 29);
            pageTitle.Margin = new Thickness(0, 3, 0, 15);
            layout.Children.Add(pageTitle);

            var console = new Grid();
            console.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(0.86, GridUnitType.Star) });
            console.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(23) });
            console.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.14, GridUnitType.Star) });
            var divider = new Border { Width = 1, Background = Theme.Line, HorizontalAlignment = HorizontalAlignment.Center };
            Grid.SetColumn(divider, 1);
            console.Children.Add(divider);
            layout.Children.Add(console);

            var setup = new StackPanel();
            Grid.SetColumn(setup, 2);
            console.Children.Add(setup);
            setup.Children.Add(BuildTrack());
            setup.Children.Add(new Border { Background = Theme.Line, Height = 1, Margin = new Thickness(0, 3, 0, 13) });

            var modeHeader = new DockPanel { Margin = new Thickness(0, 0, 0, 8) };
            var bindingHint = Theme.Label("← / →", 12, Theme.Muted);
            bindingHint.FontFamily = Theme.MonoFont;
            DockPanel.SetDock(bindingHint, Dock.Right);
            modeHeader.Children.Add(bindingHint);
            modeHeader.Children.Add(Theme.Label("입력 모드", 13, Theme.Muted, true));
            setup.Children.Add(modeHeader);
            var modeRow = new UniformGrid { Rows = 1 };
            var four = Theme.Button("4K  NORMAL");
            var six = Theme.Button("6K  HARD");
            four.FontSize = six.FontSize = 16;
            four.Margin = new Thickness(0, 0, 4, 0);
            six.Margin = new Thickness(4, 0, 0, 0);
            modeRow.Children.Add(four);
            modeRow.Children.Add(six);
            setup.Children.Add(modeRow);

            var speedRow = new DockPanel { Margin = new Thickness(0, 9, 0, 0) };
            var minus = Theme.Button("−");
            var plus = Theme.Button("+");
            minus.MinWidth = plus.MinWidth = 34;
            minus.Height = plus.Height = 32;
            var speed = Theme.Label("", 15, Theme.Mint, true);
            speed.FontFamily = Theme.MonoFont;
            speed.Width = 65;
            speed.TextAlignment = TextAlignment.Center;
            var adjustment = new StackPanel { Orientation = Orientation.Horizontal };
            adjustment.Children.Add(minus);
            adjustment.Children.Add(speed);
            adjustment.Children.Add(plus);
            DockPanel.SetDock(adjustment, Dock.Right);
            speedRow.Children.Add(adjustment);
            speedRow.Children.Add(Theme.Label("노트 속도", 14, Theme.Text, true));
            setup.Children.Add(speedRow);
            System.Windows.Automation.AutomationProperties.SetName(minus, "노트 속도 낮추기");
            System.Windows.Automation.AutomationProperties.SetName(plus, "노트 속도 높이기");

            songStart = Theme.Button("플레이 시작", true);
            songStart.Height = 47;
            songStart.FontSize = 15;
            songStart.Margin = new Thickness(0, 17, 0, 0);
            songStart.Click += async (sender, args) => await StartSolo((Button)sender);
            setup.Children.Add(songStart);
            var shortcuts = Theme.Label("Enter 시작   ·   Space 미리 듣기   ·   Esc 돌아가기", 12, Theme.Muted);
            shortcuts.Margin = new Thickness(1, 13, 0, 0);
            layout.Children.Add(shortcuts);

            var library = new Grid();
            library.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            library.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            library.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            library.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            library.Children.Add(TrackEntry());
            var previewHeader = new DockPanel { Margin = new Thickness(0, 0, 0, 8) };
            var previewMode = Theme.Label("", 12, Theme.Mint, true);
            DockPanel.SetDock(previewMode, Dock.Right);
            previewHeader.Children.Add(previewMode);
            previewHeader.Children.Add(Theme.Label("채보 미리보기", 13, Theme.Muted, true));
            Grid.SetRow(previewHeader, 1);
            library.Children.Add(previewHeader);
            var previewHost = new Grid { MinHeight = 226, ClipToBounds = true };
            Grid.SetRow(previewHost, 2);
            library.Children.Add(previewHost);
            var previewMeta = new StackPanel { Margin = new Thickness(0, 9, 0, 0) };
            var chartInfo = Theme.Label("", 13, Theme.Text, true);
            var best = Theme.Label("", 13, Theme.Muted);
            previewMeta.Children.Add(chartInfo);
            previewMeta.Children.Add(best);
            Grid.SetRow(previewMeta, 3);
            library.Children.Add(previewMeta);
            console.Children.Add(library);

            Action refresh = delegate
            {
                int lanes = preferences.Lanes;
                Theme.Select(four, lanes == 4);
                Theme.Select(six, lanes == 6);
                speed.Text = (preferences.Speed / 10d).ToString("0.0") + "×";
                minus.IsEnabled = preferences.Speed > 7;
                plus.IsEnabled = preferences.Speed < 22;
                var notes = Chart.Create(lanes);
                previewMode.Text = Mode(lanes);
                int holds = notes.Count(note => note.EndTime.HasValue);
                chartInfo.Text = notes.Length + " 노트" + (holds == 0 ? "" : "   /   " + holds + " 롱노트");
                var record = preferences.Best(lanes);
                best.Text = record == null ? "최고 기록 · —" :
                    "최고 기록 · " + record.Score.ToString("D7") + " / " + record.Accuracy.ToString("0.00") + "%";
                var view = new HighwayView(notes, preferences.Keys(lanes).Select(Theme.KeyName).ToArray(),
                    previewKeys, preferences.Speed / 10d) { MotionEnabled = EffectsEnabled };
                chartPreview = view;
                view.SizeChanged += delegate { if (chartPreview == view) RenderSongPreview(); };
                previewHost.Children.Clear();
                previewHost.Children.Add(view);
            };
            changeSongMode = lanes =>
            {
                if (lanes == preferences.Lanes) return;
                preferences.Lanes = lanes;
                refresh();
                SavePreferences();
            };
            Action<int> changeSpeed = direction =>
            {
                int speedValue = Math.Max(7, Math.Min(22, preferences.Speed + direction));
                if (speedValue == preferences.Speed) return;
                preferences.Speed = speedValue;
                refresh();
                SavePreferences();
            };
            four.Click += delegate { changeSongMode(4); };
            six.Click += delegate { changeSongMode(6); };
            minus.Click += delegate { changeSpeed(-1); };
            plus.Click += delegate { changeSpeed(1); };
            refresh();
            SetScreen(Screen.Songs, layout);
            Keyboard.Focus(this);
        }

        private FrameworkElement BuildTrack()
        {
            var content = new StackPanel();
            var overview = new Grid();
            overview.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            overview.ColumnDefinitions.Add(new ColumnDefinition());
            var cover = new Image { Source = TrackCover(), Width = 142, Height = 142,
                VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(0, 0, 17, 0) };
            overview.Children.Add(cover);
            var info = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
            Grid.SetColumn(info, 1);
            var title = Theme.Display("PRISM BREAK", 39);
            title.TextWrapping = TextWrapping.NoWrap;
            info.Children.Add(new Viewbox { Child = title, StretchDirection = StretchDirection.DownOnly,
                HorizontalAlignment = HorizontalAlignment.Left });
            info.Children.Add(Theme.Label("MuWorld Original", 13, Theme.Muted));
            var details = Theme.Label("144 BPM   /   1:06", 13, Theme.Muted);
            details.FontFamily = Theme.MonoFont;
            details.Margin = new Thickness(0, 8, 0, 9);
            info.Children.Add(details);
            samplePlay = Theme.Button("미리 듣기");
            samplePlay.Height = 33;
            samplePlay.HorizontalAlignment = HorizontalAlignment.Left;
            samplePlay.Click += async (sender, args) => await TogglePreview((Button)sender);
            info.Children.Add(samplePlay);
            overview.Children.Add(info);
            content.Children.Add(overview);
            songWaveform = new WaveformView { Margin = new Thickness(0, 10, 0, 10), Height = 38 };
            System.Windows.Automation.AutomationProperties.SetName(songWaveform, "PRISM BREAK 음량 파형");
            content.Children.Add(songWaveform);
            return content;
        }

        private FrameworkElement TrackEntry()
        {
            var row = new DockPanel();
            row.Children.Add(new Image { Source = TrackCover(), Width = 43, Height = 43,
                Margin = new Thickness(0, 0, 10, 0) });
            var labels = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
            labels.Children.Add(Theme.Label("PRISM BREAK", 14, Theme.Text, true));
            labels.Children.Add(Theme.Label("MuWorld Original", 12, Theme.Muted));
            row.Children.Add(labels);
            var selected = new Border { Child = row, Padding = new Thickness(10, 7, 8, 7),
                Background = Theme.Selected, BorderBrush = Theme.Accent, BorderThickness = new Thickness(2, 0, 0, 0),
                Margin = new Thickness(0, 0, 0, 16) };
            return selected;
        }

        private bool HandleSongKeys(KeyEventArgs e)
        {
            if (Keyboard.Modifiers != ModifierKeys.None) return false;
            if ((screen == Screen.Songs || screen == Screen.Records) && e.Key == Key.Escape)
            {
                e.Handled = true;
                if (!e.IsRepeat) ShowHome();
                return true;
            }
            if (screen != Screen.Songs) return false;
            if (e.Key == Key.Left || e.Key == Key.Right)
            {
                e.Handled = true;
                if (!e.IsRepeat && changeSongMode != null) changeSongMode(e.Key == Key.Left ? 4 : 6);
                return true;
            }
            // Focused buttons retain their usual keyboard activation behavior.
            if (Keyboard.FocusedElement is ButtonBase) return false;
            if (e.Key == Key.Space || e.Key == Key.Enter)
            {
                e.Handled = true;
                if (!e.IsRepeat)
                {
                    var button = e.Key == Key.Space ? samplePlay : songStart;
                    if (button != null && button.IsEnabled) button.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent));
                }
                return true;
            }
            return false;
        }

        private void RenderSongPreview()
        {
            double time = preview && audio != null ? audio.PositionSeconds : 0;
            if (chartPreview != null)
                chartPreview.Render(preview ? time - preferences.VisualOffset / 1000d : PreviewStillTime, null, 0);
            if (songWaveform != null) songWaveform.SetTime(time, preview && EffectsEnabled);
        }

        private void ResetPreviewSurface() { RenderSongPreview(); }
    }
}
