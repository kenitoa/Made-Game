using System;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Data;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;

namespace MuWorld
{
    internal static class Theme
    {
        internal static readonly Brush Background = Ink(0x0B0D15);
        internal static readonly Brush Panel = Ink(0x10131F);
        internal static readonly Brush Raised = Ink(0x161A28);
        internal static readonly Brush Line = Ink(0x292C41);
        internal static readonly Brush Text = Ink(0xF0EEF8);
        internal static readonly Brush Muted = Ink(0xA8ABBE);
        internal static readonly Brush Accent = Ink(0xC7BBF6);
        internal static readonly Brush Mint = Ink(0x9AC4EE);
        internal static readonly Brush Pink = Ink(0xF79AB1);
        internal static readonly Brush Selected = Ink(0x251F3A);
        internal static readonly FontFamily DisplayFont = new FontFamily("Segoe UI, Malgun Gothic");
        internal static readonly FontFamily MonoFont = new FontFamily("Consolas, Malgun Gothic");
        internal static readonly CultureInfo Local = CultureInfo.GetCultureInfo("ko-KR");
        private static readonly ControlTemplate ButtonTemplate = CreateButtonTemplate(typeof(Button));
        private static readonly ControlTemplate PadTemplate = CreateButtonTemplate(typeof(ToggleButton));
        private static ControlTemplate sliderTemplate;
        private static ControlTemplate checkTemplate;

        internal static SolidColorBrush Ink(uint rgb)
        {
            var brush = new SolidColorBrush(Color.FromRgb((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb));
            brush.Freeze();
            return brush;
        }

        internal static TextBlock Label(string text, double size = 15, Brush color = null, bool bold = false)
        {
            return new TextBlock { Text = text, FontSize = size, Foreground = color ?? Text,
                FontWeight = bold ? FontWeights.Bold : FontWeights.Normal,
                VerticalAlignment = VerticalAlignment.Center, TextWrapping = TextWrapping.Wrap };
        }

        internal static TextBlock Display(string text, double size, Brush color = null)
        {
            var label = Label(text, size, color, true);
            label.FontFamily = DisplayFont;
            return label;
        }

        internal static Button Button(string text, bool primary = false)
        {
            return new Button { Content = text, Height = 40, MinWidth = 64, Padding = new Thickness(15, 0, 15, 0),
                Template = ButtonTemplate, Background = primary ? Accent : Raised,
                Foreground = primary ? Background : Text, BorderBrush = primary ? Accent : Line,
                BorderThickness = new Thickness(1), FontWeight = FontWeights.SemiBold };
        }

        internal static void Select(Button button, bool selected)
        {
            button.Background = selected ? Selected : Raised;
            button.Foreground = selected ? Text : Muted;
            button.BorderBrush = selected ? Accent : Line;
        }

        internal static ToggleButton KeyPad()
        {
            return new ToggleButton { Height = 41, Template = PadTemplate, Background = Raised,
                Foreground = Text, BorderBrush = Line, BorderThickness = new Thickness(1),
                FontFamily = MonoFont, FontWeight = FontWeights.Bold };
        }

        internal static string KeyName(Key key)
        {
            if (key >= Key.D0 && key <= Key.D9) return ((int)key - (int)Key.D0).ToString(CultureInfo.InvariantCulture);
            if (key >= Key.NumPad0 && key <= Key.NumPad9)
                return "NUM" + ((int)key - (int)Key.NumPad0).ToString(CultureInfo.InvariantCulture);
            switch (key)
            {
                case Key.OemComma: return ",";
                case Key.OemPeriod: return ".";
                case Key.OemSemicolon: return ";";
                default: return key.ToString();
            }
        }

        internal static Slider Slider(int value, int min, int max)
        {
            if (sliderTemplate == null) sliderTemplate = CreateSliderTemplate();
            return new Slider { Value = value, Minimum = min, Maximum = max, TickFrequency = 1,
                IsSnapToTickEnabled = true, IsMoveToPointEnabled = true, SmallChange = 1, LargeChange = 5, Height = 22,
                Background = Line, Foreground = Accent, BorderBrush = Mint, Template = sliderTemplate };
        }

        internal static CheckBox CheckBox(string label, bool value)
        {
            if (checkTemplate == null) checkTemplate = CreateCheckTemplate();
            return new CheckBox { Content = label, IsChecked = value, Template = checkTemplate,
                Background = Raised, Foreground = Text, BorderBrush = Muted, FontWeight = FontWeights.SemiBold };
        }

        internal static Border Card(UIElement body, Thickness? padding = null)
        {
            return new Border { BorderThickness = new Thickness(1), BorderBrush = Line, CornerRadius = new CornerRadius(7),
                Background = Panel, Padding = padding ?? new Thickness(16), Child = body };
        }

        private static ControlTemplate CreateButtonTemplate(Type controlType)
        {
            var template = new ControlTemplate(controlType);
            var border = new FrameworkElementFactory(typeof(Border), "Chrome");
            border.SetValue(Border.CornerRadiusProperty, new CornerRadius(4));
            BindTemplate(border, Border.BackgroundProperty, "Background");
            BindTemplate(border, Border.BorderBrushProperty, "BorderBrush");
            BindTemplate(border, Border.BorderThicknessProperty, "BorderThickness");
            BindTemplate(border, Border.PaddingProperty, "Padding");
            var content = new FrameworkElementFactory(typeof(ContentPresenter));
            content.SetValue(FrameworkElement.HorizontalAlignmentProperty, HorizontalAlignment.Center);
            content.SetValue(FrameworkElement.VerticalAlignmentProperty, VerticalAlignment.Center);
            border.AppendChild(content);
            template.VisualTree = border;
            var hover = new Trigger { Property = UIElement.IsMouseOverProperty, Value = true };
            hover.Setters.Add(new Setter(Border.BorderBrushProperty, Mint, "Chrome"));
            template.Triggers.Add(hover);
            if (controlType == typeof(ToggleButton))
            {
                var active = new Trigger { Property = ToggleButton.IsCheckedProperty, Value = true };
                active.Setters.Add(new Setter(Border.BackgroundProperty, Line, "Chrome"));
                active.Setters.Add(new Setter(Border.BorderBrushProperty, Accent, "Chrome"));
                template.Triggers.Add(active);
            }
            var focused = new Trigger { Property = UIElement.IsKeyboardFocusedProperty, Value = true };
            focused.Setters.Add(new Setter(Border.BorderBrushProperty, Mint, "Chrome"));
            focused.Setters.Add(new Setter(Border.BorderThicknessProperty, new Thickness(2), "Chrome"));
            template.Triggers.Add(focused);
            var pressed = new Trigger { Property = ButtonBase.IsPressedProperty, Value = true };
            pressed.Setters.Add(new Setter(UIElement.OpacityProperty, 0.78, "Chrome"));
            template.Triggers.Add(pressed);
            var disabled = new Trigger { Property = UIElement.IsEnabledProperty, Value = false };
            disabled.Setters.Add(new Setter(UIElement.OpacityProperty, 0.50, "Chrome"));
            template.Triggers.Add(disabled);
            return template;
        }

        private static ControlTemplate CreateSliderTemplate()
        {
            return (ControlTemplate)XamlReader.Parse(@"
                <ControlTemplate xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation'
                                 xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Slider'>
                    <Border x:Name='FocusFrame' BorderBrush='Transparent' BorderThickness='1' Padding='2,0' Background='Transparent'>
                        <Grid>
                            <Border Background='{TemplateBinding Background}' Height='3' Margin='5,0' VerticalAlignment='Center' />
                            <Track x:Name='PART_Track'>
                                <Track.DecreaseRepeatButton>
                                    <RepeatButton Command='Slider.DecreaseLarge' Focusable='False'>
                                        <RepeatButton.Template>
                                            <ControlTemplate TargetType='RepeatButton'>
                                                <Border Background='Transparent'>
                                                    <Border Height='3' VerticalAlignment='Center' Margin='5,0,0,0'
                                                            Background='{Binding Foreground, RelativeSource={RelativeSource AncestorType=Slider}}' />
                                                </Border>
                                            </ControlTemplate>
                                        </RepeatButton.Template>
                                    </RepeatButton>
                                </Track.DecreaseRepeatButton>
                                <Track.IncreaseRepeatButton>
                                    <RepeatButton Command='Slider.IncreaseLarge' Focusable='False'>
                                        <RepeatButton.Template>
                                            <ControlTemplate TargetType='RepeatButton'>
                                                <Border Background='Transparent' />
                                            </ControlTemplate>
                                        </RepeatButton.Template>
                                    </RepeatButton>
                                </Track.IncreaseRepeatButton>
                                <Track.Thumb>
                                    <Thumb Width='12' Height='15' VerticalAlignment='Center'>
                                        <Thumb.Template>
                                            <ControlTemplate TargetType='Thumb'>
                                                <Border Background='{Binding Foreground, RelativeSource={RelativeSource AncestorType=Slider}}' />
                                            </ControlTemplate>
                                        </Thumb.Template>
                                    </Thumb>
                                </Track.Thumb>
                            </Track>
                        </Grid>
                    </Border>
                    <ControlTemplate.Triggers>
                        <Trigger Property='IsKeyboardFocused' Value='True'>
                            <Setter TargetName='FocusFrame' Property='BorderBrush' Value='{Binding BorderBrush, RelativeSource={RelativeSource TemplatedParent}}' />
                        </Trigger>
                    </ControlTemplate.Triggers>
                </ControlTemplate>");
        }

        private static ControlTemplate CreateCheckTemplate()
        {
            var template = new ControlTemplate(typeof(CheckBox));
            var row = new FrameworkElementFactory(typeof(StackPanel));
            row.SetValue(StackPanel.OrientationProperty, Orientation.Horizontal);
            row.SetValue(System.Windows.Controls.Panel.BackgroundProperty, Brushes.Transparent);
            var box = new FrameworkElementFactory(typeof(Border), "Box");
            box.SetValue(FrameworkElement.WidthProperty, 20.0);
            box.SetValue(FrameworkElement.HeightProperty, 20.0);
            box.SetValue(FrameworkElement.MarginProperty, new Thickness(0, 0, 9, 0));
            box.SetValue(Border.BorderThicknessProperty, new Thickness(1));
            BindTemplate(box, Border.BackgroundProperty, "Background");
            BindTemplate(box, Border.BorderBrushProperty, "BorderBrush");
            var tick = new FrameworkElementFactory(typeof(TextBlock), "Tick");
            tick.SetValue(TextBlock.TextProperty, "✓");
            tick.SetValue(TextBlock.ForegroundProperty, Background);
            tick.SetValue(TextBlock.FontWeightProperty, FontWeights.Bold);
            tick.SetValue(FrameworkElement.HorizontalAlignmentProperty, HorizontalAlignment.Center);
            tick.SetValue(FrameworkElement.VerticalAlignmentProperty, VerticalAlignment.Center);
            tick.SetValue(UIElement.VisibilityProperty, Visibility.Hidden);
            box.AppendChild(tick);
            row.AppendChild(box);
            var content = new FrameworkElementFactory(typeof(ContentPresenter));
            content.SetValue(FrameworkElement.VerticalAlignmentProperty, VerticalAlignment.Center);
            row.AppendChild(content);
            template.VisualTree = row;
            var checkedState = new Trigger { Property = ToggleButton.IsCheckedProperty, Value = true };
            checkedState.Setters.Add(new Setter(Border.BackgroundProperty, Accent, "Box"));
            checkedState.Setters.Add(new Setter(Border.BorderBrushProperty, Accent, "Box"));
            checkedState.Setters.Add(new Setter(UIElement.VisibilityProperty, Visibility.Visible, "Tick"));
            template.Triggers.Add(checkedState);
            var focused = new Trigger { Property = UIElement.IsKeyboardFocusedProperty, Value = true };
            focused.Setters.Add(new Setter(Border.BorderBrushProperty, Mint, "Box"));
            focused.Setters.Add(new Setter(Border.BorderThicknessProperty, new Thickness(2), "Box"));
            template.Triggers.Add(focused);
            return template;
        }

        private static void BindTemplate(FrameworkElementFactory element, DependencyProperty property, string name)
        {
            element.SetBinding(property, new Binding(name) { RelativeSource = RelativeSource.TemplatedParent });
        }
    }
}
