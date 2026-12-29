using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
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
        private const double SoloLead = 0.9;
        private const double PreviewSeconds = 12;
        private Button previewButton;
        private bool frameAttached;
        private Performance run;
        private TimeSpan previousFrame = TimeSpan.MinValue;

        private sealed class Performance
        {
            internal Engine Engine;
            internal int Lanes;
            internal bool Online;
            internal bool Paused;
            internal long Start;
            internal long LeadRemaining;
            internal double InputOffset;
            internal double VisualOffset;
            internal double Time = -1;
            internal readonly bool[] Held = new bool[6];
            internal readonly bool[] Keyboard = new bool[6];
            internal readonly int[] Touch = new int[6];
            internal readonly Dictionary<int, int> TouchOwners = new Dictionary<int, int>();
            internal readonly int[] Timing = new int[HitTimingView.Bins];
            internal double TimingSum;
            internal int TimingCount;
            internal string Grade;
            internal long GradeAt;
            internal long ReportAt;
            internal int DisplaySecond = -1;
            internal TextBlock Status, Score, Accuracy, Remote;
            internal Border Overlay;
            internal TextBlock OverlayText;
            internal Button Pause;
            internal StackPanel PauseActions;
            internal HighwayView View;
            internal ScaleTransform Progress;
        }

        private async Task StartSolo(Button button)
        {
            StopPerformance();
            int version = screenVersion;
            int request = playbackRequest;
            button.IsEnabled = false;
            var playback = await EnsureAudio();
            button.IsEnabled = true;
            if (playback == null || version != screenVersion || request != playbackRequest) return;
            try { StartPerformance(preferences.Lanes, Stopwatch.GetTimestamp() + Ticks(SoloLead), false); }
            catch (Exception error) { ShowSongs(); AudioFailure(error); }
        }

        private void StartPerformance(int lanes, long start, bool online)
        {
            var performance = new Performance { Lanes = lanes, Start = start, Online = online,
                InputOffset = preferences.InputOffset / 1000d, VisualOffset = preferences.VisualOffset / 1000d };
            performance.Engine = new Engine(Chart.Create(lanes), lanes, judgment =>
            {
                performance.Grade = judgment.Grade.ToString().ToUpperInvariant();
                performance.GradeAt = Stopwatch.GetTimestamp();
                if (judgment.Grade != MuWorld.Rhythm.Grade.Miss)
                {
                    double error = judgment.Delta * 1000;
                    int bin = HitTimingView.Middle + (int)Math.Round(error / 12);
                    performance.Timing[Math.Max(0, Math.Min(HitTimingView.Bins - 1, bin))]++;
                    performance.TimingSum += error;
                    performance.TimingCount++;
                }
                performance.View.PulseHit(judgment.Lane, judgment.Grade, Seconds(performance.GradeAt));
                UpdateScore(performance);
            });
            performance.View = new HighwayView(performance.Engine.Notes,
                preferences.Keys(lanes).Select(Theme.KeyName).ToArray(), performance.Held,
                preferences.Speed / 10d) { MotionEnabled = EffectsEnabled };
            audio.Reset();
            audio.Volume = preferences.Volume / 100f;
            run = performance;
            SetScreen(Screen.Play, BuildPlay(performance), false);
            UpdateScore(performance);
            audio.PlayAt(start);
            AttachFrames();
            Keyboard.Focus(this);
        }

        private FrameworkElement BuildPlay(Performance performance)
        {
            var layout = new Grid();
            layout.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            layout.RowDefinitions.Add(new RowDefinition { Height = new GridLength(2) });
            layout.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            var head = new Grid { Margin = new Thickness(0, 0, 0, 13) };
            head.ColumnDefinitions.Add(new ColumnDefinition());
            head.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            head.ColumnDefinitions.Add(new ColumnDefinition());
            var song = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
            var title = Theme.Display("PRISM BREAK", 21);
            title.FontWeight = FontWeights.Medium;
            song.Children.Add(title);
            var artist = Theme.Label("MuWorld Original", 12, Theme.Muted);
            artist.Margin = new Thickness(0, 2, 0, 0);
            song.Children.Add(artist);
            head.Children.Add(song);
            var mode = Theme.Label(Mode(performance.Lanes), 12, Theme.Accent, true);
            mode.FontFamily = Theme.MonoFont;
            Grid.SetColumn(mode, 1);
            head.Children.Add(mode);
            var back = Theme.Button(performance.Online ? "대전 나가기" : "곡 선택");
            back.Background = Brushes.Transparent;
            back.Click += delegate { if (performance.Online) ShowPeer(); else ShowSongs(); };
            var pause = Theme.Button("일시정지");
            pause.Visibility = performance.Online ? Visibility.Collapsed : Visibility.Visible;
            pause.Click += delegate { TogglePause(); };
            performance.Pause = pause;
            var navigation = Buttons(back, pause);
            navigation.HorizontalAlignment = HorizontalAlignment.Right;
            navigation.VerticalAlignment = VerticalAlignment.Center;
            Grid.SetColumn(navigation, 2);
            head.Children.Add(navigation);
            layout.Children.Add(head);

            var track = new Grid { Background = Theme.Line };
            performance.Progress = new ScaleTransform(0, 1);
            track.Children.Add(new Border { Background = Theme.Accent, RenderTransform = performance.Progress });
            Grid.SetRow(track, 1);
            layout.Children.Add(track);

            var arena = new Grid { Margin = new Thickness(0, 13, 0, 0) };
            arena.ColumnDefinitions.Add(new ColumnDefinition());
            arena.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(3.05, GridUnitType.Star) });
            arena.ColumnDefinitions.Add(new ColumnDefinition());
            var left = new StackPanel { Margin = new Thickness(0, 12, 11, 12) };
            var time = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 0, 0, 17) };
            performance.Status = Number(SongTimeLabel(0), 14, Theme.Text);
            time.Children.Add(performance.Status);
            time.Children.Add(Number(" / " + SongTimeLabel((int)Chart.Duration), 12, Theme.Muted));
            left.Children.Add(time);
            left.Children.Add(Rule());
            Stat(left, "HI-SPEED", 22, Theme.Accent).Text = (preferences.Speed / 10d).ToString("0.0") + "×";
            left.Children.Add(Number(Chart.Bpm + " BPM", 12, Theme.Muted));
            if (!performance.Online)
            {
                var help = Theme.Label("Esc  일시정지", 12, Theme.Muted);
                help.Margin = new Thickness(0, 10, 0, 0);
                left.Children.Add(help);
            }
            arena.Children.Add(left);

            var right = new StackPanel { Margin = new Thickness(12, 11, 0, 12) };
            performance.Score = Stat(right, "SCORE", 23);
            right.Children.Add(Rule());
            performance.Accuracy = Stat(right, "ACCURACY", 21);
            if (performance.Online)
            {
                right.Children.Add(Rule());
                performance.Remote = Stat(right, "상대 SCORE", 21, Theme.Mint);
            }
            Grid.SetColumn(right, 2);
            arena.Children.Add(right);

            var stage = new Grid();
            stage.Children.Add(performance.View);
            performance.View.TouchDown += TouchPress;
            performance.View.TouchUp += TouchRelease;
            performance.View.LostTouchCapture += TouchRelease;
            var overlayContent = new StackPanel { HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center };
            performance.OverlayText = Theme.Display("준비", 29, Theme.Text);
            performance.OverlayText.FontWeight = FontWeights.Medium;
            performance.OverlayText.TextAlignment = TextAlignment.Center;
            overlayContent.Children.Add(performance.OverlayText);
            var resume = Theme.Button("계속하기", true);
            resume.Click += delegate { TogglePause(); };
            var restart = Theme.Button("다시 시작");
            restart.Click += async delegate { await StartSolo(restart); };
            performance.PauseActions = Buttons(resume, restart);
            performance.PauseActions.Margin = new Thickness(0, 13, 0, 0);
            performance.PauseActions.Visibility = Visibility.Collapsed;
            overlayContent.Children.Add(performance.PauseActions);
            var pausePanel = Theme.Card(overlayContent, new Thickness(19, 13, 19, 13));
            pausePanel.HorizontalAlignment = HorizontalAlignment.Center;
            pausePanel.VerticalAlignment = VerticalAlignment.Center;
            pausePanel.Background = new SolidColorBrush(Color.FromArgb(242, 16, 19, 31));
            performance.Overlay = new Border { Child = pausePanel, Background =
                new SolidColorBrush(Color.FromArgb(100, 11, 13, 21)), Visibility = Visibility.Visible };
            stage.Children.Add(performance.Overlay);
            Grid.SetColumn(stage, 1);
            arena.Children.Add(stage);
            Grid.SetRow(arena, 2);
            layout.Children.Add(arena);
            return layout;
        }

        private static TextBlock Stat(Panel panel, string label, double size, Brush color = null)
        {
            var stack = new StackPanel();
            stack.Children.Add(Number(label, 11, Theme.Muted));
            var value = Number("—", size, color ?? Theme.Text);
            value.Margin = new Thickness(0, 4, 0, 0);
            stack.Children.Add(value);
            stack.Margin = new Thickness(0, 0, 4, 8);
            panel.Children.Add(stack);
            return value;
        }

        private static TextBlock Number(string value, double size, Brush color)
        {
            var text = Theme.Label(value, size, color);
            text.FontFamily = Theme.MonoFont;
            text.TextWrapping = TextWrapping.NoWrap;
            return text;
        }

        private static Border Rule()
        {
            return new Border { Height = 1, Background = Theme.Line, Margin = new Thickness(0, 0, 0, 9) };
        }

        private static long Ticks(double seconds) { return (long)Math.Round(seconds * Stopwatch.Frequency); }
        private static double Seconds(long ticks) { return (double)ticks / Stopwatch.Frequency; }
        private static string SongTimeLabel(int seconds) { return (seconds / 60) + ":" + (seconds % 60).ToString("D2"); }

        private static long InputTime(int messageTimestamp)
        {
            int handlingTick = Environment.TickCount;
            return InputClock.EstimateTimestamp(Stopwatch.GetTimestamp(), Stopwatch.Frequency, handlingTick, messageTimestamp);
        }

        private void HandleKeyDown(object sender, KeyEventArgs e)
        {
            if (HandleSongKeys(e)) return;
            if (HandleSettingsKey(e)) return;
            var performance = run;
            if (performance == null) return;
            var key = e.Key == Key.ImeProcessed ? e.ImeProcessedKey : e.Key;
            if (key == Key.Escape)
            {
                e.Handled = true;
                if (!e.IsRepeat && !performance.Online) TogglePause();
                return;
            }
            int lane = Array.IndexOf(preferences.Keys(performance.Lanes), key);
            if (lane < 0 || (Keyboard.Modifiers & (ModifierKeys.Control | ModifierKeys.Alt | ModifierKeys.Windows)) != 0)
                return;
            e.Handled = true;
            if (!e.IsRepeat && !performance.Keyboard[lane])
            {
                long time = InputTime(e.Timestamp);
                if (!CanHit(performance, time)) return;
                performance.Keyboard[lane] = true;
                SetLane(performance, lane, time);
            }
        }

        private void HandleKeyUp(object sender, KeyEventArgs e)
        {
            if (HandleSettingsRelease(e)) return;
            var performance = run;
            if (performance == null) return;
            var key = e.Key == Key.ImeProcessed ? e.ImeProcessedKey : e.Key;
            int lane = Array.IndexOf(preferences.Keys(performance.Lanes), key);
            if (lane < 0 || !performance.Keyboard[lane]) return;
            e.Handled = true;
            performance.Keyboard[lane] = false;
            SetLane(performance, lane, InputTime(e.Timestamp));
        }

        private void TouchPress(object sender, TouchEventArgs e)
        {
            var performance = run;
            long time = InputTime(e.Timestamp);
            if (performance == null || !CanHit(performance, time)) return;
            var view = performance.View;
            int lane = view.LaneAt(e.GetTouchPoint(view).Position);
            if (lane < 0 || performance.TouchOwners.ContainsKey(e.TouchDevice.Id)) return;
            e.Handled = true;
            e.TouchDevice.Capture(view);
            performance.TouchOwners.Add(e.TouchDevice.Id, lane);
            performance.Touch[lane]++;
            SetLane(performance, lane, time);
        }

        private void TouchRelease(object sender, TouchEventArgs e)
        {
            var performance = run;
            int lane;
            if (performance == null || !performance.TouchOwners.TryGetValue(e.TouchDevice.Id, out lane)) return;
            e.Handled = true;
            performance.TouchOwners.Remove(e.TouchDevice.Id);
            if (e.TouchDevice.Captured == performance.View) e.TouchDevice.Capture(null);
            performance.Touch[lane]--;
            SetLane(performance, lane, InputTime(e.Timestamp));
        }

        private static bool CanHit(Performance performance, long time)
        {
            return !performance.Paused && time >= performance.Start;
        }

        private void SetLane(Performance performance, int lane, long timestamp)
        {
            bool held = performance.Keyboard[lane] || performance.Touch[lane] != 0;
            if (held == performance.Held[lane]) return;
            performance.Held[lane] = held;
            double at = audio.PositionAt(timestamp) - performance.InputOffset;
            if (held) performance.Engine.Press(lane, at);
            else performance.Engine.Release(lane, at);
        }

        private void ReleaseInputs(Performance performance)
        {
            long time = Stopwatch.GetTimestamp();
            performance.TouchOwners.Clear();
            Array.Clear(performance.Touch, 0, 6);
            Array.Clear(performance.Keyboard, 0, 6);
            for (int i = 0; i < performance.Lanes; i++) SetLane(performance, i, time);
        }

        private void LostFocusDuringPlay(object sender, EventArgs e)
        {
            ClearInputTest();
            var performance = run;
            if (performance == null) return;
            if (!performance.Online && !performance.Paused) TogglePause();
            if (run == performance) ReleaseInputs(performance);
        }

        private void TogglePause()
        {
            var performance = run;
            if (performance == null || performance.Online) return;
            try
            {
                if (performance.Paused)
                {
                    performance.Paused = false;
                    if (performance.LeadRemaining > 0)
                    {
                        performance.Start = Stopwatch.GetTimestamp() + performance.LeadRemaining;
                        performance.LeadRemaining = 0;
                        audio.PlayAt(performance.Start);
                    }
                    else audio.Play();
                    performance.Pause.Content = "일시정지";
                    performance.PauseActions.Visibility = Visibility.Collapsed;
                    if (Stopwatch.GetTimestamp() >= performance.Start) performance.Overlay.Visibility = Visibility.Collapsed;
                    Keyboard.Focus(this);
                }
                else
                {
                    performance.LeadRemaining = Math.Max(0, performance.Start - Stopwatch.GetTimestamp());
                    audio.Pause();
                    performance.Paused = true;
                    performance.OverlayText.Text = "일시정지";
                    performance.Pause.Content = "계속하기";
                    performance.PauseActions.Visibility = Visibility.Visible;
                    performance.Overlay.Visibility = Visibility.Visible;
                }
            }
            catch (Exception error) { ShowSongs(); AudioFailure(error); }
        }

        private void AttachFrames()
        {
            if (frameAttached) return;
            frameAttached = true;
            previousFrame = TimeSpan.MinValue;
            CompositionTarget.Rendering += RenderFrame;
        }

        private void DetachFrames()
        {
            if (!frameAttached) return;
            frameAttached = false;
            CompositionTarget.Rendering -= RenderFrame;
        }

        private void RenderFrame(object sender, EventArgs args)
        {
            var render = (RenderingEventArgs)args;
            if (previousFrame == render.RenderingTime) return;
            previousFrame = render.RenderingTime;
            if (audio == null) return;
            if (audio.Error != null)
            {
                var error = audio.Error;
                if (run != null) { if (run.Online) ShowPeer(); else ShowSongs(); }
                else
                {
                    StopCalibration();
                    StopPerformance();
                    ResetPreviewSurface();
                }
                AudioFailure(error);
                return;
            }
            if (preview)
            {
                if (audio.PositionSeconds >= PreviewSeconds || audio.IsEnded)
                {
                    StopPerformance();
                    ResetPreviewSurface();
                }
                else RenderSongPreview();
                return;
            }
            if (RenderCalibration()) return;
            var performance = run;
            if (performance == null || performance.Paused) return;
            long now = Stopwatch.GetTimestamp();
            if (now < performance.Start)
            {
                double remaining = Seconds(performance.Start - now);
                performance.View.Render(-remaining - performance.VisualOffset, null, 0);
                string caption = remaining > 1 ? Math.Ceiling(remaining).ToString() : "준비";
                if (caption != performance.OverlayText.Text) performance.OverlayText.Text = caption;
                return;
            }
            if (!audio.IsPlaying && !audio.IsEnded) return;
            if (performance.Overlay.Visibility == Visibility.Visible)
                performance.Overlay.Visibility = Visibility.Collapsed;
            double time = audio.PositionAt(now);
            performance.Time = Math.Max(performance.Time, time);
            time = performance.Time;
            performance.Engine.Advance(time - performance.InputOffset);
            performance.Progress.ScaleX = Math.Min(1, time / Chart.Duration);
            double displayTime = time - performance.VisualOffset;
            int second = (int)time;
            if (performance.DisplaySecond != second)
            {
                performance.DisplaySecond = second;
                performance.Status.Text = SongTimeLabel(second);
            }
            var stats = performance.Engine.Stats;
            string grade = Seconds(now - performance.GradeAt) < 0.5 ? performance.Grade : null;
            performance.View.Render(displayTime, grade, stats.Combo);
            if (performance.Online && Seconds(now - performance.ReportAt) >= 0.2)
            {
                performance.ReportAt = now;
                PublishScore(performance, false);
            }
            if (audio.IsEnded) FinishPerformance(performance);
        }

        private void UpdateScore(Performance performance)
        {
            if (performance.Score == null) return;
            var stats = performance.Engine.Stats;
            performance.Score.Text = stats.Score.ToString("D7");
            performance.Accuracy.Text = stats.Accuracy.ToString("0.00") + "%";
        }

        private void StopPerformance()
        {
            playbackRequest++;
            bool active = run != null || preview;
            if (previewButton != null) previewButton.Content = "미리 듣기";
            run = null;
            preview = false;
            previewButton = null;
            DetachFrames();
            if (audio != null && audio.Error == null && (active || audio.IsPlaying))
            {
                try { audio.Pause(); }
                catch (Exception error) { AudioFailure(error); }
            }
        }

        private void FinishPerformance(Performance performance)
        {
            var stats = performance.Engine.Finish(performance.Time - performance.InputOffset);
            if (performance.Online) PublishScore(performance, true);
            bool best = !performance.Online && preferences.UpdateBest(performance.Lanes, stats.Score,
                stats.MaxCombo, stats.Accuracy);
            StopPerformance();
            var result = new StackPanel { MaxWidth = 880 };
            var header = new DockPanel { Margin = new Thickness(0, 7, 0, 17) };
            var mode = Number(Mode(performance.Lanes) + (performance.Online ? " / P2P" : ""), 12, Theme.Accent);
            DockPanel.SetDock(mode, Dock.Right);
            header.Children.Add(mode);
            var title = new StackPanel();
            title.Children.Add(Theme.Label("플레이 결과", 12, Theme.Muted));
            var track = Theme.Display("PRISM BREAK", 27);
            track.FontWeight = FontWeights.Medium;
            track.Margin = new Thickness(0, 3, 0, 0);
            title.Children.Add(track);
            header.Children.Add(title);
            result.Children.Add(header);
            result.Children.Add(Rule());

            var summary = new Grid { Margin = new Thickness(0, 10, 0, 16) };
            summary.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(128) });
            summary.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.3, GridUnitType.Star) });
            summary.ColumnDefinitions.Add(new ColumnDefinition());
            var rank = new StackPanel { Margin = new Thickness(0, 0, 12, 0) };
            var rankLabel = Theme.Label("등급", 12, Theme.Muted);
            rankLabel.TextAlignment = TextAlignment.Center;
            rank.Children.Add(rankLabel);
            var grade = Theme.Display(Grade(stats.Accuracy), 70, Theme.Accent);
            grade.FontWeight = FontWeights.Light;
            grade.TextAlignment = TextAlignment.Center;
            System.Windows.Automation.AutomationProperties.SetName(grade, "등급 " + grade.Text);
            rank.Children.Add(grade);
            if (best)
            {
                var record = Theme.Label("새 최고 기록", 12, Theme.Accent, true);
                record.TextAlignment = TextAlignment.Center;
                rank.Children.Add(record);
            }
            summary.Children.Add(rank);

            var score = new StackPanel { Margin = new Thickness(21, 0, 15, 0) };
            Stat(score, "SCORE", 36).Text = stats.Score.ToString("D7");
            var statsRow = new UniformGrid { Rows = 1, Margin = new Thickness(0, 7, 0, 0) };
            Stat(statsRow, "ACCURACY", 19, Theme.Accent).Text = stats.Accuracy.ToString("0.00") + "%";
            Stat(statsRow, "MAX COMBO", 19).Text = stats.MaxCombo.ToString();
            score.Children.Add(statsRow);
            AddSummaryColumn(summary, score, 1);

            var breakdown = new StackPanel { Margin = new Thickness(20, 0, 1, 0) };
            var label = Number("JUDGMENT", 11, Theme.Muted);
            label.Margin = new Thickness(0, 0, 0, 7);
            breakdown.Children.Add(label);
            AddJudgement(breakdown, "PERFECT", stats.Perfect, Theme.Accent);
            AddJudgement(breakdown, "GREAT", stats.Great, Theme.Mint);
            AddJudgement(breakdown, "GOOD", stats.Good, Theme.Text);
            AddJudgement(breakdown, "MISS", stats.Miss, Theme.Pink);
            AddSummaryColumn(summary, breakdown, 2);

            result.Children.Add(summary);
            result.Children.Add(Rule());
            var timing = BuildTimingReport(performance);
            result.Children.Add(timing);
            if (performance.Online)
            {
                peerResult = Theme.Label("", 15, Theme.Mint, true);
                peerResult.Margin = new Thickness(0, 10, 0, 0);
                result.Children.Add(peerResult);
            }
            var back = Theme.Button(performance.Online ? "P2P 대전" : "곡 선택");
            back.Click += delegate { if (performance.Online) ShowPeer(); else ShowSongs(); };
            var buttons = Buttons(back);
            if (!performance.Online)
            {
                var retry = Theme.Button("다시 플레이", true);
                retry.Margin = new Thickness(8, 0, 0, 0);
                retry.Click += async delegate { await StartSolo(retry); };
                buttons.Children.Add(retry);
            }
            buttons.Margin = new Thickness(0, 15, 0, 0);
            buttons.HorizontalAlignment = HorizontalAlignment.Center;
            result.Children.Add(buttons);
            SetScreen(Screen.Result, result);
            if (best) SavePreferences();
            if (performance.Online) PollPeer(null, EventArgs.Empty);
            else Keyboard.Focus(buttons.Children[buttons.Children.Count - 1]);
        }

        private static void AddSummaryColumn(Grid summary, FrameworkElement body, int column)
        {
            var divider = new Border { BorderBrush = Theme.Line, BorderThickness = new Thickness(1, 0, 0, 0), Child = body };
            Grid.SetColumn(divider, column);
            summary.Children.Add(divider);
        }

        private static void AddJudgement(Panel parent, string label, int count, Brush color)
        {
            var row = new DockPanel { Margin = new Thickness(0, 0, 0, 6) };
            var total = Number(count.ToString(), 14, Theme.Text);
            DockPanel.SetDock(total, Dock.Right);
            row.Children.Add(total);
            row.Children.Add(Theme.Label(label, 12, color, true));
            parent.Children.Add(row);
        }

        private static FrameworkElement BuildTimingReport(Performance performance)
        {
            var panel = new StackPanel();
            var header = new DockPanel { Margin = new Thickness(0, 1, 0, 8) };
            string timingSummary = "표시할 유효 판정 없음";
            if (performance.TimingCount > 0)
                timingSummary = "평균 " + (performance.TimingSum / performance.TimingCount).ToString("+0.0;-0.0;0.0")
                    + " ms   ·   " + performance.TimingCount + "회";
            var summaryText = Theme.Label(timingSummary, 13, Theme.Muted);
            DockPanel.SetDock(summaryText, Dock.Right);
            header.Children.Add(summaryText);
            header.Children.Add(Theme.Label("입력 타이밍", 16, Theme.Text, true));
            panel.Children.Add(header);
            if (performance.TimingCount == 0) return panel;
            var graph = new HitTimingView(performance.Timing) { Height = 54 };
            System.Windows.Automation.AutomationProperties.SetName(graph, "유효한 입력의 타이밍 분포");
            panel.Children.Add(graph);
            var axis = new UniformGrid { Rows = 1, Margin = new Thickness(0, 3, 0, 0) };
            axis.Children.Add(Theme.Label("이른 입력", 12, Theme.Mint));
            var middle = Theme.Label("0 ms", 12, Theme.Muted);
            middle.TextAlignment = TextAlignment.Center;
            axis.Children.Add(middle);
            var late = Theme.Label("늦은 입력", 12, Theme.Accent);
            late.TextAlignment = TextAlignment.Right;
            axis.Children.Add(late);
            panel.Children.Add(axis);
            return panel;
        }

        private static string Grade(double accuracy)
        {
            if (accuracy >= 98) return "S";
            if (accuracy >= 90) return "A";
            if (accuracy >= 80) return "B";
            if (accuracy >= 65) return "C";
            return "D";
        }
    }
}
