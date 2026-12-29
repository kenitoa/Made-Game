using System;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using MuWorld.Rhythm;

namespace MuWorld
{
    internal sealed partial class MainWindow
    {
        private readonly ToggleButton[] bindingButtons = new ToggleButton[6];
        private readonly Border[] keyIndicators = new Border[6];
        private readonly bool[] keyTests = new bool[6];
        private int remapLane = -1;
        private TextBlock mappingStatus;
        private Slider inputAdjustment, visualAdjustment;
        private TextBlock calibrationStatus;
        private Border calibrationPulse;
        private Button calibrationButton, applyCalibration;
        private TapCalibration taps;
        private bool visualPhase;
        private bool calibrationLit;
        private int calibrationTapCount;
        private long calibrationStart;
        private CalibrationResult audioCalibration;
        private CalibrationResult visualCalibration;

        private void ShowSettings()
        {
            LeaveScreen();
            remapLane = -1;
            ClearInputTest();
            var settings = new StackPanel { MaxWidth = 1040 };
            settings.Children.Add(Theme.Display("설정", 29));
            var columns = new Grid { Margin = new Thickness(0, 10, 0, 0) };
            columns.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.12, GridUnitType.Star) });
            columns.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(12) });
            columns.ColumnDefinitions.Add(new ColumnDefinition());
            var timing = new StackPanel();
            timing.Children.Add(Theme.Display("오디오 · 타이밍", 23));
            Adjustment(timing, "음량", " %", preferences.Volume, 0, 100,
                value => { preferences.Volume = value; if (audio != null && audio.Error == null && taps == null)
                    { try { audio.Volume = value / 100f; } catch (Exception error) { AudioFailure(error); } } },
                value => value + " %");
            Adjustment(timing, "노트 속도", "×", preferences.Speed, 7, 22, value => preferences.Speed = value,
                value => (value / 10d).ToString("0.0") + "×");
            inputAdjustment = Adjustment(timing, "입력 보정", " ms", preferences.InputOffset, -200, 200,
                value => preferences.InputOffset = value);
            visualAdjustment = Adjustment(timing, "화면 보정", " ms", preferences.VisualOffset, -200, 200,
                value => preferences.VisualOffset = value);
            AddHint(timing, "입력 +로 판정 입력을 앞당기고, 화면 +로 노트가 판정선에 닿는 표시 시점을 늦춥니다.");
            var controlsPadding = new Thickness(14, 11, 14, 11);
            columns.Children.Add(Theme.Card(timing, controlsPadding));
            var input = new StackPanel();
            input.Children.Add(Theme.Display("키 설정", 23));
            var four = Theme.Button("4K");
            var six = Theme.Button("6K");
            var modePicker = Buttons(four, six);
            modePicker.Margin = new Thickness(0, 10, 0, 0);
            input.Children.Add(modePicker);
            var keys = new UniformGrid { Rows = 1, Margin = new Thickness(0, 10, 0, 0) };
            var indicators = new UniformGrid { Rows = 1, Margin = new Thickness(0, 3, 0, 0) };
            for (int i = 0; i < 6; i++)
            {
                int lane = i;
                var binding = Theme.KeyPad();
                binding.Margin = new Thickness(0, 0, 4, 0);
                binding.Click += delegate
                {
                    if (taps != null) { binding.IsChecked = false; return; }
                    remapLane = binding.IsChecked == true ? lane : -1;
                    RefreshBindings();
                    SetMappingStatus(remapLane >= 0 ? (lane + 1) + "번 레인에 지정할 키를 누르세요. (Esc 취소)" : "");
                };
                bindingButtons[i] = binding;
                keys.Children.Add(binding);
                var indicator = new Border { Height = 3, Background = Theme.Line,
                    Margin = new Thickness(0, 0, 4, 0) };
                keyIndicators[i] = indicator;
                indicators.Children.Add(indicator);
            }
            input.Children.Add(keys);
            input.Children.Add(indicators);
            mappingStatus = Theme.Label("", 13, Theme.Mint);
            mappingStatus.Margin = new Thickness(0, 5, 0, 0);
            mappingStatus.Visibility = Visibility.Collapsed;
            input.Children.Add(mappingStatus);
            AddHint(input, "바꿀 레인의 키 버튼을 누르세요. 여러 키를 눌러 동시 입력을 확인할 수 있습니다.");
            var separator = new Border { Height = 1, Background = Theme.Line, Margin = new Thickness(0, 10, 0, 10) };
            input.Children.Add(separator);
            var effects = Theme.CheckBox("화면 효과 줄이기", preferences.ReduceEffects);
            effects.Checked += delegate { preferences.ReduceEffects = true; RefreshBackdrop(); SavePreferences(); };
            effects.Unchecked += delegate { preferences.ReduceEffects = false; RefreshBackdrop(); SavePreferences(); };
            input.Children.Add(effects);
            AddHint(input, "박자에 맞춘 배경 움직임과 빛 효과를 줄입니다.");
            Action refresh = delegate
            {
                Theme.Select(four, preferences.Lanes == 4);
                Theme.Select(six, preferences.Lanes == 6);
                RefreshBindings();
                SetMappingStatus("");
            };
            four.Click += delegate { preferences.Lanes = 4; remapLane = -1; refresh(); SavePreferences(); };
            six.Click += delegate { preferences.Lanes = 6; remapLane = -1; refresh(); SavePreferences(); };
            refresh();
            var keyboard = Theme.Card(input, controlsPadding);
            Grid.SetColumn(keyboard, 2);
            columns.Children.Add(keyboard);
            settings.Children.Add(columns);

            var calibrationPanel = new StackPanel();
            calibrationPanel.Children.Add(Theme.Display("박자 보정", 23));
            AddHint(calibrationPanel, "또렷하게 반복되는 소리에 맞춰 스페이스를 누르세요. 다음 단계에서는 화면 신호를 따라 누릅니다. 각각 12회입니다.");
            calibrationPulse = new Border { Height = 8, Background = Theme.Line, Margin = new Thickness(0, 9, 0, 9) };
            calibrationPanel.Children.Add(calibrationPulse);
            calibrationStatus = Theme.Label("오디오·화면 보정 측정 대기", 13, Theme.Mint);
            calibrationButton = Theme.Button("탭 보정 시작", true);
            applyCalibration = Theme.Button("측정값 적용");
            applyCalibration.IsEnabled = false;
            calibrationButton.Click += async delegate { await ToggleCalibration(); };
            applyCalibration.Click += delegate { ApplyCalibration(); };
            var calibrationActions = new DockPanel();
            var actions = Buttons(calibrationButton, applyCalibration);
            DockPanel.SetDock(actions, Dock.Right);
            actions.Margin = new Thickness(10, 0, 0, 0);
            calibrationActions.Children.Add(actions);
            calibrationActions.Children.Add(calibrationStatus);
            calibrationPanel.Children.Add(calibrationActions);
            var panel = Theme.Card(calibrationPanel, controlsPadding);
            panel.Margin = new Thickness(0, 12, 0, 0);
            settings.Children.Add(panel);
            SetScreen(Screen.Settings, settings);
        }

        private Slider Adjustment(StackPanel panel, string name, string unit, int value, int min, int max,
            Action<int> update, Func<int, string> format = null)
        {
            format = format ?? (number => number.ToString("+0;-0;0") + unit);
            var line = new Grid { Margin = new Thickness(0, 6, 0, 0), MinHeight = 28 };
            line.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(72) });
            line.ColumnDefinitions.Add(new ColumnDefinition());
            line.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(59) });
            var output = Theme.Label(format(value), 13, Theme.Accent, true);
            output.TextAlignment = TextAlignment.Right;
            output.FontFamily = Theme.MonoFont;
            Grid.SetColumn(output, 2);
            line.Children.Add(output);
            line.Children.Add(Theme.Label(name, 13));
            var slider = Theme.Slider(value, min, max);
            slider.VerticalAlignment = VerticalAlignment.Center;
            slider.Margin = new Thickness(0, 0, 5, 0);
            Grid.SetColumn(slider, 1);
            line.Children.Add(slider);
            panel.Children.Add(line);
            System.Windows.Automation.AutomationProperties.SetName(slider, name);
            slider.ValueChanged += delegate
            {
                int selected = (int)slider.Value;
                output.Text = format(selected);
                update(selected);
            };
            slider.LostKeyboardFocus += delegate { SavePreferences(); };
            slider.AddHandler(MouseLeftButtonUpEvent, new MouseButtonEventHandler(
                delegate { SavePreferences(); }), true);
            return slider;
        }

        private static void AddHint(Panel panel, string message)
        {
            var hint = Theme.Label(message, 13, Theme.Muted);
            hint.Margin = new Thickness(0, 6, 0, 0);
            panel.Children.Add(hint);
        }

        private void RefreshBindings()
        {
            var keys = preferences.Keys(preferences.Lanes);
            for (int i = 0; i < bindingButtons.Length; i++)
            {
                bool visible = i < keys.Length;
                bindingButtons[i].Visibility = visible ? Visibility.Visible : Visibility.Collapsed;
                keyIndicators[i].Visibility = visible ? Visibility.Visible : Visibility.Collapsed;
                if (!visible) continue;
                bindingButtons[i].Content = Theme.KeyName(keys[i]);
                bindingButtons[i].IsChecked = remapLane == i;
                System.Windows.Automation.AutomationProperties.SetName(bindingButtons[i],
                    (i + 1) + "번 레인 " + Theme.KeyName(keys[i]));
            }
            ClearInputTest();
        }

        private void SetMappingStatus(string message)
        {
            mappingStatus.Text = message;
            mappingStatus.Visibility = string.IsNullOrEmpty(message) ? Visibility.Collapsed : Visibility.Visible;
        }

        private void ClearInputTest()
        {
            for (int i = 0; i < keyTests.Length; i++)
            {
                if (!keyTests[i]) continue;
                keyTests[i] = false;
                keyIndicators[i].Background = Theme.Line;
            }
        }

        private bool HandleSettingsKey(KeyEventArgs e)
        {
            if (screen != Screen.Settings) return false;
            var key = e.Key == Key.ImeProcessed ? e.ImeProcessedKey : e.Key;
            if (taps != null)
            {
                if (key == Key.Space && !e.IsRepeat) taps.RegisterTap(audio.PositionAt(InputTime(e.Timestamp)));
                if (key == Key.Escape && !e.IsRepeat) CancelCalibration("보정을 취소했습니다.");
                if (key == Key.Space || key == Key.Escape) e.Handled = true;
                return e.Handled;
            }
            if (remapLane >= 0)
            {
                e.Handled = true;
                if (e.IsRepeat) return true;
                if (key == Key.Escape)
                {
                    remapLane = -1;
                    SetMappingStatus("");
                    RefreshBindings();
                    return true;
                }
                if (!Preferences.IsLaneKey(key))
                {
                    SetMappingStatus("문자, 숫자 또는 지정 가능한 문장부호 키를 누르세요.");
                    return true;
                }
                var keys = preferences.Keys(preferences.Lanes);
                int previous = Array.IndexOf(keys, key);
                if (previous >= 0 && previous != remapLane)
                {
                    SetMappingStatus("이 모드에서 이미 사용하는 키입니다.");
                    return true;
                }
                keys[remapLane] = key;
                remapLane = -1;
                RefreshBindings();
                SetMappingStatus("입력 키를 저장했습니다.");
                SavePreferences();
                return true;
            }
            int lane = Array.IndexOf(preferences.Keys(preferences.Lanes), key);
            if (lane < 0) return false;
            keyTests[lane] = true;
            keyIndicators[lane].Background = Theme.Mint;
            return true;
        }

        private bool HandleSettingsRelease(KeyEventArgs e)
        {
            if (screen != Screen.Settings) return false;
            var key = e.Key == Key.ImeProcessed ? e.ImeProcessedKey : e.Key;
            int lane = Array.IndexOf(preferences.Keys(preferences.Lanes), key);
            if (lane < 0 || !keyTests[lane]) return false;
            keyTests[lane] = false;
            keyIndicators[lane].Background = Theme.Line;
            e.Handled = true;
            return true;
        }

        private async System.Threading.Tasks.Task ToggleCalibration()
        {
            if (taps != null) { CancelCalibration("보정을 취소했습니다."); return; }
            int version = screenVersion;
            var button = calibrationButton;
            button.IsEnabled = false;
            var playback = await EnsureAudio();
            button.IsEnabled = true;
            if (playback == null || version != screenVersion) return;
            remapLane = -1;
            RefreshBindings();
            applyCalibration.IsEnabled = false;
            try
            {
                StartCalibrationPhase(false);
                calibrationButton.Content = "보정 중지";
                Keyboard.Focus(this);
            }
            catch (Exception error) { CancelCalibration("보정에 실패했습니다."); AudioFailure(error); }
        }

        private void StartCalibrationPhase(bool visual)
        {
            audio.Reset();
            audio.Volume = visual ? 0 : Math.Max(0.15f, preferences.Volume / 100f);
            visualPhase = visual;
            taps = new TapCalibration();
            calibrationTapCount = -1;
            calibrationLit = false;
            calibrationPulse.Background = Theme.Line;
            calibrationStart = Stopwatch.GetTimestamp() + Ticks(SoloLead);
            calibrationStatus.Text = visual ? "화면 보정 준비" : "오디오 보정 준비";
            audio.PlayAt(calibrationStart);
            AttachFrames();
        }

        private bool RenderCalibration()
        {
            if (taps == null) return false;
            long now = Stopwatch.GetTimestamp();
            if (now < calibrationStart) return true;
            double time = audio.PositionAt(now);
            if (calibrationTapCount != taps.TapCount)
            {
                calibrationTapCount = taps.TapCount;
                calibrationStatus.Text = (visualPhase ? "화면 " : "오디오 ") + calibrationTapCount + " / " + TapCalibration.TargetTaps;
            }
            int beat = (int)Math.Floor((time - Chart.CalibrationBeatOffset) / Chart.BeatLength + 0.5);
            double age = time - Chart.CalibrationPulseAt(beat);
            bool lit = visualPhase && beat >= 0 && age >= 0 && age < 0.085;
            if (lit != calibrationLit)
            {
                calibrationLit = lit;
                calibrationPulse.Background = lit ? Theme.Mint : Theme.Line;
            }
            if (!taps.Complete && time < TapCalibration.EndTime) return true;
            CalibrationResult result;
            if (!taps.TryGetResult(out result))
            {
                CancelCalibration("탭 간 편차가 크거나 표본이 부족합니다. 박자에 맞춰 다시 시도하세요.");
                return true;
            }
            if (!visualPhase)
            {
                audioCalibration = result;
                try { StartCalibrationPhase(true); }
                catch (Exception error) { CancelCalibration("보정에 실패했습니다."); AudioFailure(error); }
                return true;
            }
            visualCalibration = result;
            StopCalibration();
            calibrationButton.Content = "탭 보정 시작";
            calibrationStatus.Text = "입력 " + Offset(audioCalibration.OffsetMilliseconds).ToString("+0;-0;0")
                + " ms  ·  화면 " + Offset(audioCalibration.OffsetMilliseconds - result.OffsetMilliseconds).ToString("+0;-0;0")
                + " ms  ·  오디오/화면 편차 " + audioCalibration.JitterMilliseconds.ToString("0")
                + "/" + result.JitterMilliseconds.ToString("0") + " ms";
            applyCalibration.IsEnabled = true;
            return true;
        }

        private static int Offset(double value)
        {
            return Math.Max(-200, Math.Min(200, (int)Math.Round(value)));
        }

        private void ApplyCalibration()
        {
            inputAdjustment.Value = Offset(audioCalibration.OffsetMilliseconds);
            visualAdjustment.Value = Offset(audioCalibration.OffsetMilliseconds - visualCalibration.OffsetMilliseconds);
            SavePreferences();
            applyCalibration.IsEnabled = false;
            calibrationStatus.Text = "입력과 화면 보정값을 적용했습니다.";
        }

        private void CancelCalibration(string message)
        {
            StopCalibration();
            calibrationButton.Content = "탭 보정 시작";
            calibrationStatus.Text = message;
        }

        private void StopCalibration()
        {
            if (taps == null) return;
            taps = null;
            calibrationPulse.Background = Theme.Line;
            if (audio != null && audio.Error == null)
            {
                try { audio.Pause(); audio.Volume = preferences.Volume / 100f; }
                catch (Exception error) { AudioFailure(error); }
            }
            DetachFrames();
        }
    }
}
