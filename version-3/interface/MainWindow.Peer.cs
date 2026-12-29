using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Threading;
using MuWorld.Network;
using MuWorld.Rhythm;

namespace MuWorld
{
    internal sealed partial class MainWindow
    {
        private const int DefaultPeerPort = 42424;
        private static readonly TimeSpan PeerPollInterval = TimeSpan.FromMilliseconds(120);
        private PeerMatch peer;
        private PeerRoom room;
        private DispatcherTimer peerTimer;
        private TextBlock peerResult;
        private Task<string> peerContentId;
        private int? localPeerFinalScore;

        private sealed class PeerRoom
        {
            internal int Lanes;
            internal bool Working;
            internal TextBox Address, Port, SharedAddress;
            internal Button Four, Six, Host, Join, Ready, Start, Disconnect;
            internal TextBlock Status, Details, LocalReadiness, RemoteReadiness;
            internal StackPanel Share;
            internal Grid Readiness;
        }

        private void ShowPeer()
        {
            LeaveScreen();
            var lobby = new PeerRoom { Lanes = preferences.Lanes };
            room = lobby;
            var layout = new StackPanel { MaxWidth = 1040 };
            layout.Children.Add(Theme.Display("P2P 대전", 37));
            var description = Theme.Label("같은 네트워크에서 두 플레이어가 PRISM BREAK의 같은 키 모드로 대전합니다.",
                14, Theme.Muted);
            description.Margin = new Thickness(0, 3, 0, 14);
            layout.Children.Add(description);

            var columns = new Grid();
            columns.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.15, GridUnitType.Star) });
            columns.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(12) });
            columns.ColumnDefinitions.Add(new ColumnDefinition());

            var connection = new StackPanel();
            connection.Children.Add(Theme.Display("방 연결", 23));
            lobby.Four = Theme.Button(Mode(4));
            lobby.Six = Theme.Button(Mode(6));
            lobby.Four.Click += delegate { lobby.Lanes = 4; UpdatePeerRoom(lobby, null); };
            lobby.Six.Click += delegate { lobby.Lanes = 6; UpdatePeerRoom(lobby, null); };
            var modes = Buttons(lobby.Four, lobby.Six);
            modes.Margin = new Thickness(0, 10, 0, 12);
            connection.Children.Add(modes);

            var endpoint = new Grid { Margin = new Thickness(0, 0, 0, 14) };
            endpoint.ColumnDefinitions.Add(new ColumnDefinition());
            endpoint.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(100) });
            lobby.Address = PeerInput("", "상대 IPv4 주소", 21);
            lobby.Port = PeerInput(DefaultPeerPort.ToString(CultureInfo.InvariantCulture), "연결 포트", 5);
            endpoint.Children.Add(PeerField("상대 IPv4 주소", lobby.Address));
            var portField = PeerField("포트", lobby.Port);
            portField.Margin = new Thickness(12, 0, 0, 0);
            Grid.SetColumn(portField, 1);
            endpoint.Children.Add(portField);
            connection.Children.Add(endpoint);

            lobby.Host = Theme.Button("방 만들기", true);
            lobby.Join = Theme.Button("직접 접속");
            AutomationProperties.SetHelpText(lobby.Host, "지정한 포트에서 상대를 기다립니다.");
            AutomationProperties.SetHelpText(lobby.Join, "방장의 IPv4 주소와 포트로 연결합니다.");
            lobby.Host.Click += async delegate { await ConnectPeer(lobby, true); };
            lobby.Join.Click += async delegate { await ConnectPeer(lobby, false); };
            connection.Children.Add(Buttons(lobby.Host, lobby.Join));
            var addressHint = Theme.Label("참가할 때 주소 칸에 IP:포트를 함께 붙여넣을 수 있습니다.", 13, Theme.Muted);
            addressHint.Margin = new Thickness(0, 8, 0, 0);
            connection.Children.Add(addressHint);
            lobby.SharedAddress = PeerInput("", "공유할 방 주소", 96);
            lobby.SharedAddress.IsReadOnly = true;
            lobby.SharedAddress.Height = double.NaN;
            lobby.SharedAddress.MinHeight = 36;
            lobby.SharedAddress.TextWrapping = TextWrapping.Wrap;
            lobby.SharedAddress.Foreground = Theme.Mint;
            lobby.Share = PeerField("공유할 주소 · 선택해서 복사", lobby.SharedAddress);
            lobby.Share.Margin = new Thickness(0, 12, 0, 0);
            lobby.Share.Visibility = Visibility.Collapsed;
            connection.Children.Add(lobby.Share);
            columns.Children.Add(Theme.Card(connection));

            var session = new StackPanel();
            session.Children.Add(Theme.Display("대기실", 23));
            lobby.Status = Theme.Label("", 18, Theme.Mint, true);
            lobby.Status.Margin = new Thickness(0, 10, 0, 5);
            session.Children.Add(lobby.Status);
            lobby.Details = Theme.Label("", 13, Theme.Muted);
            lobby.Details.MinHeight = 40;
            session.Children.Add(lobby.Details);
            lobby.Readiness = new Grid { Margin = new Thickness(0, 8, 0, 0) };
            lobby.Readiness.ColumnDefinitions.Add(new ColumnDefinition());
            lobby.Readiness.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(8) });
            lobby.Readiness.ColumnDefinitions.Add(new ColumnDefinition());
            lobby.Readiness.Children.Add(PeerReadiness("나", out lobby.LocalReadiness));
            var remote = PeerReadiness("상대", out lobby.RemoteReadiness);
            Grid.SetColumn(remote, 2);
            lobby.Readiness.Children.Add(remote);
            session.Children.Add(lobby.Readiness);
            lobby.Ready = Theme.Button("준비");
            lobby.Ready.Click += async delegate { await ReadyPeer(lobby); };
            lobby.Start = Theme.Button("대전 시작", true);
            lobby.Start.Click += delegate
            {
                if (peer != null) peer.TryStart();
                PollPeer(null, EventArgs.Empty);
            };
            lobby.Disconnect = Theme.Button("연결 종료");
            lobby.Disconnect.Click += delegate
            {
                ClosePeerConnection();
                UpdatePeerRoom(lobby, null);
                Notice(null);
            };
            var actions = new WrapPanel { Margin = new Thickness(0, 10, 0, 0) };
            foreach (Button button in new[] { lobby.Ready, lobby.Start, lobby.Disconnect })
            {
                button.Margin = new Thickness(0, 0, 6, 6);
                actions.Children.Add(button);
            }
            session.Children.Add(actions);
            var status = Theme.Card(session);
            Grid.SetColumn(status, 2);
            columns.Children.Add(status);
            layout.Children.Add(columns);
            UpdatePeerRoom(lobby, null);
            SetScreen(Screen.Peer, layout);
        }

        private static TextBox PeerInput(string value, string name, int max)
        {
            var box = new TextBox
            {
                Text = value, MaxLength = max, Height = 36, VerticalContentAlignment = VerticalAlignment.Center,
                Background = Theme.Raised, Foreground = Theme.Text, BorderBrush = Theme.Line, Padding = new Thickness(8, 0, 8, 0),
                CaretBrush = Theme.Accent, FontFamily = Theme.MonoFont
            };
            box.GotKeyboardFocus += delegate { box.BorderBrush = Theme.Mint; };
            box.LostKeyboardFocus += delegate { box.BorderBrush = Theme.Line; };
            AutomationProperties.SetName(box, name);
            return box;
        }

        private static Border PeerReadiness(string label, out TextBlock readiness)
        {
            var contents = new StackPanel();
            contents.Children.Add(Theme.Label(label, 12, Theme.Muted));
            readiness = Theme.Label("", 14, Theme.Text, true);
            readiness.Margin = new Thickness(0, 3, 0, 0);
            contents.Children.Add(readiness);
            return new Border { Child = contents, Background = Theme.Raised, BorderBrush = Theme.Line,
                BorderThickness = new Thickness(1), Padding = new Thickness(9, 6, 9, 6) };
        }

        private static StackPanel PeerField(string title, TextBox input)
        {
            var field = new StackPanel();
            var label = Theme.Label(title, 13, Theme.Muted);
            label.Margin = new Thickness(0, 0, 0, 5);
            field.Children.Add(label);
            field.Children.Add(input);
            return field;
        }

        private async Task ConnectPeer(PeerRoom lobby, bool hostRoom)
        {
            if (peer != null || lobby.Working) return;
            string address = lobby.Address.Text.Trim();
            string portValue = lobby.Port.Text.Trim();
            int separator = hostRoom ? -1 : address.IndexOf(':');
            if (separator >= 0)
            {
                portValue = address.Substring(separator + 1).Trim();
                address = address.Substring(0, separator).Trim();
            }
            int port;
            if (!int.TryParse(portValue, NumberStyles.None, CultureInfo.InvariantCulture, out port)
                || port < 1 || port > 65535)
            {
                Notice("포트는 1부터 65535까지 입력할 수 있습니다.");
                (separator >= 0 ? lobby.Address : lobby.Port).Focus();
                return;
            }
            if (!hostRoom && string.IsNullOrEmpty(address))
            {
                Notice("상대 IPv4 주소를 입력하세요.");
                lobby.Address.Focus();
                return;
            }
            Notice(null);
            lobby.Working = true;
            UpdatePeerRoom(lobby, null);
            if (peerContentId == null) peerContentId = Task.Run((Func<string>)BuildPeerContentId);
            var hashing = peerContentId;
            try
            {
                string digest = await hashing;
                if (room != lobby || closing) return;
                peer = hostRoom ? PeerMatch.Host(port, lobby.Lanes, digest)
                    : PeerMatch.Join(address, port, lobby.Lanes, digest);
                if (hostRoom) lobby.SharedAddress.Text = DescribeHostAddress(peer.Snapshot.Port);
                peerTimer = new DispatcherTimer(DispatcherPriority.Background, Dispatcher) { Interval = PeerPollInterval };
                peerTimer.Tick += PollPeer;
                peerTimer.Start();
            }
            catch (SocketException error)
            {
                if (room == lobby)
                    Notice(error.SocketErrorCode == SocketError.AddressAlreadyInUse
                        ? "포트가 사용 중입니다. 다른 포트를 선택하세요."
                        : "이 PC에서 P2P 연결을 열 수 없습니다.");
            }
            catch (ArgumentException error) { if (room == lobby) Notice(error.Message); }
            catch (Exception error)
            {
                if (hashing.IsFaulted && peerContentId == hashing) peerContentId = null;
                if (room == lobby) Notice("곡 데이터 또는 P2P 연결을 준비할 수 없습니다.");
                Trace.TraceError(error.ToString());
            }
            finally
            {
                lobby.Working = false;
                if (room == lobby) UpdatePeerRoom(lobby, peer == null ? null : peer.Snapshot);
            }
        }

        private async Task ReadyPeer(PeerRoom lobby)
        {
            var connection = peer;
            if (connection == null || lobby.Working) return;
            if (connection.Snapshot.LocalReady)
            {
                connection.SetReady(false);
                UpdatePeerRoom(lobby, connection.Snapshot);
                return;
            }
            Notice(null);
            lobby.Working = true;
            UpdatePeerRoom(lobby, connection.Snapshot);
            try
            {
                var playback = await EnsureAudio();
                if (room == lobby && peer == connection && playback != null && playback.Error == null)
                    connection.SetReady(true);
            }
            finally
            {
                lobby.Working = false;
                if (room == lobby) UpdatePeerRoom(lobby, peer == null ? null : peer.Snapshot);
            }
        }

        private static void UpdatePeerRoom(PeerRoom lobby, PeerSnapshot connection)
        {
            bool disconnected = connection == null || connection.State == PeerState.Closed;
            bool canConnect = disconnected && !lobby.Working;
            lobby.Four.IsEnabled = lobby.Six.IsEnabled = lobby.Address.IsEnabled = lobby.Port.IsEnabled = canConnect;
            Theme.Select(lobby.Four, lobby.Lanes == 4);
            Theme.Select(lobby.Six, lobby.Lanes == 6);
            lobby.Host.IsEnabled = lobby.Join.IsEnabled = canConnect;
            lobby.Disconnect.IsEnabled = !disconnected;
            lobby.Disconnect.Visibility = disconnected ? Visibility.Collapsed : Visibility.Visible;
            lobby.Share.Visibility = !disconnected && connection.IsHost ? Visibility.Visible : Visibility.Collapsed;
            bool waitingForPlayers = !disconnected && connection.State == PeerState.Lobby;
            lobby.Ready.Content = waitingForPlayers && connection.LocalReady ? "준비 해제" : "준비";
            lobby.Ready.IsEnabled = waitingForPlayers && !lobby.Working && !connection.IsStarting
                && (connection.ClockReady || connection.LocalReady);
            Theme.Select(lobby.Ready, lobby.Ready.IsEnabled && !connection.LocalReady);
            lobby.Start.IsEnabled = waitingForPlayers && !lobby.Working && connection.IsHost
                && connection.ClockReady && connection.LocalReady && connection.RemoteReady && !connection.IsStarting;
            lobby.Start.Visibility = !disconnected && !connection.IsHost ? Visibility.Collapsed : Visibility.Visible;
            Theme.Select(lobby.Start, lobby.Start.IsEnabled);
            lobby.Status.Text = disconnected ? (lobby.Working ? "곡 데이터 확인 중" : "연결 전") : PeerStatus(connection, lobby.Working);
            lobby.Status.Foreground = waitingForPlayers && connection.ClockReady ? Theme.Accent : Theme.Mint;
            lobby.Details.Text = disconnected ? "방을 만들거나 방장의 주소로 접속하세요." : PeerDetails(connection);
            lobby.Readiness.Visibility = waitingForPlayers ? Visibility.Visible : Visibility.Collapsed;
            if (waitingForPlayers)
            {
                SetPeerReadiness(lobby.LocalReadiness, connection.LocalReady);
                SetPeerReadiness(lobby.RemoteReadiness, connection.RemoteReady);
            }
        }

        private static void SetPeerReadiness(TextBlock element, bool ready)
        {
            element.Text = ready ? "준비 완료" : "대기 중";
            element.Foreground = ready ? Theme.Accent : Theme.Muted;
        }

        private static string PeerStatus(PeerSnapshot connection, bool preparingAudio)
        {
            if (preparingAudio) return "오디오 준비 중";
            if (connection.State == PeerState.Listening) return "상대 연결 대기";
            if (connection.State == PeerState.Connecting) return "상대에게 연결 중";
            if (connection.IsStarting || connection.State == PeerState.Scheduled) return "대전 시작 시각 확정 중";
            if (connection.State == PeerState.Syncing || !connection.ClockReady) return "시작 시각 동기화 중";
            return "연결됨";
        }

        private static string PeerDetails(PeerSnapshot connection)
        {
            if (connection.State == PeerState.Listening) return "상대가 접속하면 양쪽에서 준비를 눌러 주세요.";
            if (connection.State == PeerState.Connecting) return "상대가 같은 포트에서 대기 중인지 확인하세요.";
            if (connection.State == PeerState.Syncing || !connection.ClockReady) return "두 PC의 시계 차이와 네트워크 지연을 측정합니다.";
            string next = !connection.LocalReady ? "준비를 눌러 오디오를 확인하세요."
                : !connection.RemoteReady ? "상대의 준비를 기다립니다."
                : connection.IsHost ? "대전 시작을 누르면 함께 플레이합니다." : "방장이 시작하면 함께 플레이합니다.";
            return next + "\n왕복 " + connection.RoundTripMs.ToString("0.0") + " ms";
        }

        private void PollPeer(object sender, EventArgs e)
        {
            if (peer == null) return;
            var snapshot = peer.Snapshot;
            if (snapshot.State == PeerState.Closed)
            {
                StopPeerTimer();
                if (screen == Screen.Peer && room != null)
                {
                    ClosePeerConnection();
                    UpdatePeerRoom(room, null);
                    Notice(snapshot.Error ?? "상대와의 연결이 종료되었습니다.");
                }
                else if (run != null && run.Online && Stopwatch.GetTimestamp() < run.Start)
                {
                    ShowPeer();
                    Notice("대전 시작 전에 상대와의 연결이 종료되었습니다.");
                }
                else
                {
                    ShowPeerScore(snapshot);
                    if (run != null && run.Online) Notice("상대와 연결이 끊겼습니다. 현재 곡은 계속 플레이할 수 있습니다.");
                }
                return;
            }
            if (screen == Screen.Peer && room != null)
            {
                if (snapshot.LocalReady && (audio == null || audio.Error != null))
                {
                    peer.SetReady(false);
                    Notice("오디오 출력 장치를 확인한 뒤 다시 준비해 주세요.");
                }
                if (snapshot.LocalStartTime.HasValue)
                {
                    long start = Ticks(snapshot.LocalStartTime.Value);
                    if (start - Stopwatch.GetTimestamp() < Ticks(0.1) || audio == null || audio.Error != null)
                    {
                        ShowPeer();
                        Notice("대전 시작 시각에 맞추지 못했습니다. 다시 연결해 주세요.");
                        return;
                    }
                    try
                    {
                        StartPerformance(room.Lanes, start, true);
                        room = null;
                    }
                    catch (Exception error)
                    {
                        ShowPeer();
                        AudioFailure(error);
                    }
                    return;
                }
                UpdatePeerRoom(room, peer.Snapshot);
            }
            else ShowPeerScore(snapshot);
        }

        private void PublishScore(Performance performance, bool final)
        {
            if (peer == null) return;
            var stats = performance.Engine.Stats;
            if (final) localPeerFinalScore = stats.Score;
            peer.SendScore(stats.Score, stats.MaxCombo, stats.Accuracy, final);
            ShowPeerScore(peer.Snapshot);
        }

        private void ShowPeerScore(PeerSnapshot snapshot)
        {
            string score = snapshot.RemoteScore.ToString("D7");
            bool closed = snapshot.State == PeerState.Closed;
            if (run != null && run.Online && run.Remote != null)
                run.Remote.Text = closed && !snapshot.RemoteFinished ? "연결 종료" : score;
            if (peerResult == null) return;
            if (snapshot.RemoteFinished)
            {
                string outcome = !localPeerFinalScore.HasValue || localPeerFinalScore.Value == snapshot.RemoteScore
                    ? "무승부" : localPeerFinalScore.Value > snapshot.RemoteScore ? "승리" : "패배";
                peerResult.Text = outcome + "   ·   상대 최종 점수 " + score + "   ·   정확도 "
                    + snapshot.RemoteAccuracy.ToString("0.00") + "%";
            }
            else peerResult.Text = closed ? "상대 연결 종료   ·   마지막으로 받은 점수 " + score : "상대 결과를 기다리는 중입니다.";
        }

        private void StopPeerTimer()
        {
            if (peerTimer == null) return;
            peerTimer.Stop();
            peerTimer.Tick -= PollPeer;
            peerTimer = null;
        }

        private void ClosePeerConnection()
        {
            StopPeerTimer();
            if (peer != null) peer.Dispose();
            peer = null;
            localPeerFinalScore = null;
        }

        private void StopPeer()
        {
            ClosePeerConnection();
            peerResult = null;
            room = null;
        }

        private static string BuildPeerContentId()
        {
            using (var song = OpenResource("PrismBreak.mp3"))
            using (var hash = SHA256.Create())
            using (var content = new CryptoStream(Stream.Null, hash, CryptoStreamMode.Write))
            {
                if (song == null) throw new FileNotFoundException("PrismBreak.mp3");
                using (var metadata = new BinaryWriter(content, Encoding.UTF8, true))
                {
                    metadata.Write(Chart.Duration);
                    metadata.Write(Chart.Bpm);
                    metadata.Write(Chart.BeatOffset);
                    metadata.Write(Mp3LeadFrames);
                    metadata.Write(Engine.PerfectWindow);
                    metadata.Write(Engine.GreatWindow);
                    metadata.Write(Engine.GoodWindow);
                    metadata.Write(Engine.HoldReleaseWindow);
                    metadata.Write(Engine.QueuedInputGrace);
                    foreach (int lanes in new[] { 4, 6 })
                    {
                        var chart = Chart.Create(lanes);
                        metadata.Write(lanes);
                        metadata.Write(chart.Length);
                        foreach (var note in chart)
                        {
                            metadata.Write(note.Lane);
                            metadata.Write(note.Time);
                            metadata.Write(note.EndTime.HasValue);
                            if (note.EndTime.HasValue) metadata.Write(note.EndTime.Value);
                        }
                    }
                }
                song.CopyTo(content, 32768);
                content.FlushFinalBlock();
                return BitConverter.ToString(hash.Hash).Replace("-", "");
            }
        }

        private static string DescribeHostAddress(int port)
        {
            try
            {
                int count = 0;
                var text = new StringBuilder();
                foreach (var network in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (network.OperationalStatus != OperationalStatus.Up || network.NetworkInterfaceType == NetworkInterfaceType.Loopback)
                        continue;
                    foreach (var item in network.GetIPProperties().UnicastAddresses)
                    {
                        if (item.Address.AddressFamily != AddressFamily.InterNetwork || System.Net.IPAddress.IsLoopback(item.Address)) continue;
                        if (count > 0) text.Append('\n');
                        text.Append(item.Address).Append(':').Append(port);
                        if (++count == 3) return text.ToString();
                    }
                }
                if (count > 0) return text.ToString();
            }
            catch (NetworkInformationException error) { Trace.TraceInformation(error.Message); }
            return "공유할 포트 " + port + "   ·   이 PC의 IPv4 주소를 함께 전달하세요.";
        }
    }
}
