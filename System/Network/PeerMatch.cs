using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

namespace MuWorld.Network
{
    public enum PeerState { Listening, Connecting, Syncing, Lobby, Scheduled, Closed }

    public sealed class PeerSnapshot
    {
        public PeerState State { get; internal set; }
        public bool IsHost { get; internal set; }
        public bool LocalReady { get; internal set; }
        public bool RemoteReady { get; internal set; }
        public bool ClockReady { get; internal set; }
        public bool IsStarting { get; internal set; }
        public double RoundTripMs { get; internal set; }
        public double UncertaintyMs { get; internal set; }
        public double? LocalStartTime { get; internal set; }
        public int RemoteScore { get; internal set; }
        public int RemoteCombo { get; internal set; }
        public double RemoteAccuracy { get; internal set; }
        public bool RemoteFinished { get; internal set; }
        public string Error { get; internal set; }
        public int Port { get; internal set; }
    }

    public sealed class PeerMatch : IDisposable
    {
        private const byte ProtocolVersion = 1;
        private const double StartLeadSeconds = 3;
        private const double MinimumStartLeadSeconds = 0.4;
        private const double ScoreIntervalSeconds = 0.2;
        private const double TimeoutSeconds = 6;
        private const double SyncTimeoutSeconds = 12;
        private const int MaximumFramesPerSecond = 100;

        private struct ScoreUpdate
        {
            internal int Score;
            internal int Combo;
            internal double Accuracy;
            internal bool Final;
        }

        private readonly object gate = new object();
        private readonly PeerClock clock = new PeerClock();
        private readonly bool isHost;
        private readonly int port;
        private readonly byte lanes;
        private readonly byte[] contentId;
        private readonly Thread worker;
        private volatile bool disposed;
        private TcpListener listener;
        private TcpClient connection;
        private PeerState state;
        private PeerSnapshot snapshot;
        private string error;
        private bool localReady;
        private bool remoteReady;
        private bool readyDirty;
        private bool clockReady;
        private double roundTripMs = double.NaN;
        private double uncertaintyMs = double.NaN;
        private bool startRequested;
        private double? offeredHostTime;
        private double? acceptedLocalTime;
        private double? localStartTime;
        private ScoreUpdate remoteScore;
        private ScoreUpdate localScore;
        private bool scoreDirty;
        private double lastScoreSent = double.NegativeInfinity;
        private double pendingPing = double.NaN;
        private double nextPing;

        public static double ClockSeconds
        {
            get { return Stopwatch.GetTimestamp() / (double)Stopwatch.Frequency; }
        }

        private PeerMatch(TcpListener listener, IPAddress address, int port, int lanes, byte[] contentId)
        {
            this.listener = listener;
            this.isHost = listener != null;
            this.port = port;
            this.lanes = (byte)lanes;
            this.contentId = contentId;
            state = isHost ? PeerState.Listening : PeerState.Connecting;
            worker = new Thread(() => Run(listener, address)) { IsBackground = true, Name = "MuWorld peer" };
            worker.Start();
        }

        public PeerSnapshot Snapshot
        {
            get
            {
                lock (gate)
                {
                    if (snapshot != null) return snapshot;
                    snapshot = new PeerSnapshot
                    {
                        State = state,
                        IsHost = isHost,
                        LocalReady = localReady,
                        RemoteReady = remoteReady,
                        ClockReady = clockReady,
                        IsStarting = startRequested || (offeredHostTime.HasValue && state == PeerState.Lobby),
                        RoundTripMs = roundTripMs,
                        UncertaintyMs = uncertaintyMs,
                        LocalStartTime = localStartTime,
                        RemoteScore = remoteScore.Score,
                        RemoteCombo = remoteScore.Combo,
                        RemoteAccuracy = remoteScore.Accuracy,
                        RemoteFinished = remoteScore.Final,
                        Error = error,
                        Port = port
                    };
                    return snapshot;
                }
            }
        }

        public static PeerMatch Host(int port, int lanes, string contentId)
        {
            byte[] id = ValidateMatch(lanes, contentId);
            if (port < 0 || port > 65535) throw new ArgumentOutOfRangeException("port");
            var listener = new TcpListener(IPAddress.Any, port);
            listener.ExclusiveAddressUse = true;
            listener.Start(1);
            try
            {
                return new PeerMatch(listener, null, ((IPEndPoint)listener.LocalEndpoint).Port, lanes, id);
            }
            catch
            {
                listener.Stop();
                throw;
            }
        }

        public static PeerMatch Join(string address, int port, int lanes, string contentId)
        {
            byte[] id = ValidateMatch(lanes, contentId);
            IPAddress ip;
            if (string.Equals(address, "localhost", StringComparison.OrdinalIgnoreCase)) ip = IPAddress.Loopback;
            else if (!IPAddress.TryParse(address, out ip) || ip.AddressFamily != AddressFamily.InterNetwork || ip.Equals(IPAddress.Any))
                throw new ArgumentException("상대 플레이어의 IPv4 주소를 입력하세요.", "address");
            if (port < 1 || port > 65535) throw new ArgumentOutOfRangeException("port");
            return new PeerMatch(null, ip, port, lanes, id);
        }

        private static byte[] ValidateMatch(int lanes, string id)
        {
            if (lanes != 4 && lanes != 6) throw new ArgumentOutOfRangeException("lanes");
            if (string.IsNullOrEmpty(id) || id.Length > 64) throw new ArgumentException("곡 데이터 버전이 필요합니다.", "id");
            foreach (char character in id)
            {
                if (character < '!' || character > '~') throw new ArgumentException("곡 데이터 버전 형식이 잘못되었습니다.", "id");
            }
            return Encoding.ASCII.GetBytes(id);
        }

        public void SetReady(bool ready)
        {
            lock (gate)
            {
                if (state != PeerState.Lobby || startRequested || offeredHostTime.HasValue || localReady == ready) return;
                if (ready && !clockReady) return;
                localReady = ready;
                readyDirty = true;
                snapshot = null;
            }
        }

        public bool TryStart()
        {
            lock (gate)
            {
                if (!isHost || !CanStart()) return false;
                startRequested = true;
                snapshot = null;
                return true;
            }
        }

        private bool CanStart()
        {
            return state == PeerState.Lobby && localReady && remoteReady && clockReady
                && !startRequested && !offeredHostTime.HasValue;
        }

        public void SendScore(int score, int combo, double accuracy, bool isFinal)
        {
            if (!IsValidScore(score, combo, accuracy)) throw new ArgumentOutOfRangeException("score");
            lock (gate)
            {
                if (state != PeerState.Scheduled || localScore.Final || ClockSeconds < localStartTime.Value) return;
                localScore = new ScoreUpdate { Score = score, Combo = combo, Accuracy = accuracy, Final = isFinal };
                scoreDirty = true;
            }
        }

        private static bool IsValidScore(int score, int combo, double accuracy)
        {
            return score >= 0 && score <= 1000000 && combo >= 0 && combo <= 10000
                && accuracy >= 0 && accuracy <= 100;
        }

        private void Run(TcpListener source, IPAddress address)
        {
            string failure = null;
            try
            {
                TcpClient client = source != null ? Accept(source) : Connect(address);
                if (client == null) return;
                using (var channel = new PeerChannel(client)) Pump(channel);
            }
            catch (InvalidDataException problem) { failure = problem.Message; }
            catch (TimeoutException problem) { failure = problem.Message; }
            catch (EndOfStreamException) { failure = "상대 플레이어가 연결을 종료했습니다."; }
            catch (SocketException problem)
            {
                failure = problem.SocketErrorCode == SocketError.ConnectionRefused
                    ? "연결을 수락하는 상대 플레이어가 없습니다."
                    : "P2P 소켓 연결을 완료할 수 없습니다.";
            }
            catch (IOException) { failure = "P2P 연결이 끊겼습니다."; }
            catch (InvalidOperationException) { failure = "P2P 소켓이 닫혔습니다."; }
            finally { Close(failure); }
        }

        private TcpClient Accept(TcpListener source)
        {
            TcpClient client = source.AcceptTcpClient();
            lock (gate)
            {
                if (disposed)
                {
                    client.Close();
                    return null;
                }
                connection = client;
                source.Stop();
                listener = null;
                state = PeerState.Syncing;
                snapshot = null;
                return client;
            }
        }

        private TcpClient Connect(IPAddress address)
        {
            TcpClient client;
            IAsyncResult request;
            lock (gate)
            {
                if (disposed) return null;
                client = new TcpClient(AddressFamily.InterNetwork);
                connection = client;
                request = client.BeginConnect(address, port, null, null);
            }
            using (WaitHandle wait = request.AsyncWaitHandle)
            {
                if (!wait.WaitOne(TimeSpan.FromSeconds(TimeoutSeconds)))
                    throw new TimeoutException("P2P 연결 시간이 초과되었습니다.");
                client.EndConnect(request);
            }
            lock (gate)
            {
                if (disposed) return null;
                state = PeerState.Syncing;
                snapshot = null;
                return client;
            }
        }

        private void Pump(PeerChannel channel)
        {
            BinaryWriter hello = channel.Begin(FrameKind.Hello);
            hello.Write(ProtocolVersion);
            hello.Write(lanes);
            hello.Write((byte)contentId.Length);
            hello.Write(contentId);
            channel.Send();
            double connectedAt = ClockSeconds;
            double lastFrame = connectedAt;
            double frameWindow = connectedAt;
            int framesInWindow = 0;
            bool compatible = false;
            while (!disposed)
            {
                BinaryReader frame = channel.Receive();
                double now = ClockSeconds;
                if (frame != null)
                {
                    if (now - frameWindow >= 1)
                    {
                        frameWindow = now;
                        framesInWindow = 0;
                    }
                    if (++framesInWindow > MaximumFramesPerSecond)
                        throw new InvalidDataException("상대 플레이어의 P2P 메시지가 너무 많습니다.");
                    if (compatible) ReceiveFrame(channel, frame, now);
                    else
                    {
                        CheckHello(frame);
                        compatible = true;
                    }
                    lastFrame = now;
                }
                if (now - lastFrame > TimeoutSeconds)
                    throw new TimeoutException("상대 플레이어의 응답 시간이 초과되었습니다.");
                if (!compatible) continue;
                if (now - connectedAt > SyncTimeoutSeconds && state == PeerState.Syncing)
                    throw new TimeoutException("시작 시각을 맞추기에는 연결 지연이 큽니다.");
                SendControls(channel, now);
                if (now >= nextPing)
                {
                    lock (gate) UpdateClock(now);
                    pendingPing = ClockSeconds;
                    SendTime(channel, FrameKind.Ping, pendingPing);
                    nextPing = now + (state == PeerState.Syncing ? 0.16 : 1.25);
                }
            }
        }

        private void CheckHello(BinaryReader frame)
        {
            if ((FrameKind)frame.ReadByte() != FrameKind.Hello || frame.ReadByte() != ProtocolVersion)
                throw new InvalidDataException("상대 플레이어의 게임 버전이 다릅니다.");
            if (frame.ReadByte() != lanes || frame.ReadByte() != contentId.Length)
                throw new InvalidDataException("상대 플레이어의 곡 데이터 또는 입력 모드가 다릅니다.");
            foreach (byte value in contentId)
            {
                if (frame.ReadByte() != value)
                    throw new InvalidDataException("상대 플레이어의 곡 데이터 또는 입력 모드가 다릅니다.");
            }
        }

        private void ReceiveFrame(PeerChannel channel, BinaryReader frame, double now)
        {
            switch ((FrameKind)frame.ReadByte())
            {
                case FrameKind.Ping:
                    BinaryWriter pong = channel.Begin(FrameKind.Pong);
                    pong.Write(ReadTime(frame));
                    pong.Write(now);
                    pong.Write(ClockSeconds);
                    channel.Send();
                    break;
                case FrameKind.Pong:
                    ReceivePong(frame, now);
                    break;
                case FrameKind.Ready:
                    lock (gate)
                    {
                        remoteReady = ReadFlag(frame);
                        snapshot = null;
                    }
                    break;
                case FrameKind.StartOffer:
                    ReceiveOffer(channel, ReadTime(frame), now);
                    break;
                case FrameKind.StartReceipt:
                    ReceiveReceipt(channel, ReadTime(frame), now);
                    break;
                case FrameKind.StartCommit:
                    ReceiveCommit(ReadTime(frame), now);
                    break;
                case FrameKind.StartDecline:
                    ReceiveDecline(ReadTime(frame));
                    break;
                case FrameKind.Score:
                    ReceiveScore(frame);
                    break;
                default:
                    throw new InvalidDataException("지원하지 않는 P2P 메시지입니다.");
            }
        }

        private void ReceivePong(BinaryReader frame, double now)
        {
            double sent = ReadTime(frame);
            double remoteReceived = ReadTime(frame);
            double remoteSent = ReadTime(frame);
            if (sent != pendingPing) return;
            pendingPing = double.NaN;
            lock (gate)
            {
                clock.Add(sent, remoteReceived, remoteSent, now);
                UpdateClock(now);
            }
        }

        private void UpdateClock(double now)
        {
            double offset;
            double delay;
            double uncertainty;
            bool synchronized = clock.Estimate(now, out offset, out delay, out uncertainty);
            double rtt = double.IsInfinity(delay) ? double.NaN : delay * 1000;
            double errorBound = double.IsInfinity(uncertainty) ? double.NaN : uncertainty * 1000;
            if (clockReady == synchronized && roundTripMs.Equals(rtt) && uncertaintyMs.Equals(errorBound)) return;
            clockReady = synchronized;
            roundTripMs = rtt;
            uncertaintyMs = errorBound;
            if (clockReady && state == PeerState.Syncing) state = PeerState.Lobby;
            snapshot = null;
        }

        private void SendControls(PeerChannel channel, double now)
        {
            bool sendReady;
            bool ready;
            double? offer = null;
            ScoreUpdate? score = null;
            lock (gate)
            {
                if (isHost && state == PeerState.Lobby && offeredHostTime.HasValue
                    && offeredHostTime.Value - now < MinimumStartLeadSeconds)
                    throw new TimeoutException("동기화 시작에 필요한 응답을 받지 못했습니다.");
                sendReady = readyDirty;
                ready = localReady;
                readyDirty = false;
                if (startRequested)
                {
                    startRequested = false;
                    snapshot = null;
                    if (CanStart()) offeredHostTime = offer = now + StartLeadSeconds;
                }
                if (scoreDirty && (localScore.Final || now - lastScoreSent >= ScoreIntervalSeconds))
                {
                    score = localScore;
                    scoreDirty = false;
                    lastScoreSent = now;
                }
            }
            if (sendReady)
            {
                channel.Begin(FrameKind.Ready).Write(ready);
                channel.Send();
            }
            if (offer.HasValue) SendTime(channel, FrameKind.StartOffer, offer.Value);
            if (score.HasValue)
            {
                ScoreUpdate update = score.Value;
                BinaryWriter writer = channel.Begin(FrameKind.Score);
                writer.Write(update.Score);
                writer.Write(update.Combo);
                writer.Write(update.Accuracy);
                writer.Write(update.Final);
                channel.Send();
            }
        }

        private void ReceiveOffer(PeerChannel channel, double hostTime, double received)
        {
            bool accepted;
            lock (gate)
            {
                if (isHost || state != PeerState.Lobby || offeredHostTime.HasValue)
                    throw new InvalidDataException("예상하지 않은 P2P 시작 요청입니다.");
                double offset;
                double delay;
                double uncertainty;
                bool synchronized = clock.Estimate(received, out offset, out delay, out uncertainty);
                accepted = localReady && remoteReady && synchronized;
                if (accepted)
                {
                    double localTarget = hostTime - offset;
                    accepted = HasLead(localTarget, received);
                    if (accepted)
                    {
                        offeredHostTime = hostTime;
                        acceptedLocalTime = localTarget;
                    }
                }
                if (!accepted)
                {
                    localReady = false;
                    readyDirty = true;
                }
                snapshot = null;
            }
            SendTime(channel, accepted ? FrameKind.StartReceipt : FrameKind.StartDecline, hostTime);
        }

        private void ReceiveReceipt(PeerChannel channel, double hostTime, double received)
        {
            lock (gate)
            {
                if (!isHost || state != PeerState.Lobby || offeredHostTime != hostTime)
                    throw new InvalidDataException("예상하지 않은 P2P 시작 응답입니다.");
                if (!HasLead(hostTime, received))
                    throw new TimeoutException("상대 플레이어에게 시작 시각을 전달할 시간이 부족합니다.");
            }
            SendTime(channel, FrameKind.StartCommit, hostTime);
            lock (gate)
            {
                if (disposed) return;
                if (!HasLead(hostTime, ClockSeconds))
                    throw new TimeoutException("상대 플레이어에게 시작 시각을 전달할 시간이 부족합니다.");
                PublishStart(hostTime);
            }
        }

        private void ReceiveCommit(double hostTime, double received)
        {
            lock (gate)
            {
                if (isHost || state != PeerState.Lobby || offeredHostTime != hostTime || !acceptedLocalTime.HasValue)
                    throw new InvalidDataException("예상하지 않은 P2P 시작 확정입니다.");
                if (!HasLead(acceptedLocalTime.Value, received))
                    throw new TimeoutException("시작 확정이 늦게 도착했습니다.");
                PublishStart(acceptedLocalTime.Value);
            }
        }

        private void ReceiveDecline(double hostTime)
        {
            lock (gate)
            {
                if (!isHost || state != PeerState.Lobby || offeredHostTime != hostTime)
                    throw new InvalidDataException("예상하지 않은 P2P 시작 거절입니다.");
                offeredHostTime = null;
                remoteReady = false;
                snapshot = null;
            }
        }

        private static bool HasLead(double start, double now)
        {
            return start - now >= MinimumStartLeadSeconds && start - now <= StartLeadSeconds + 0.5;
        }

        private void PublishStart(double localTime)
        {
            localStartTime = localTime;
            state = PeerState.Scheduled;
            snapshot = null;
        }

        private void ReceiveScore(BinaryReader frame)
        {
            int score = frame.ReadInt32();
            int combo = frame.ReadInt32();
            double accuracy = frame.ReadDouble();
            bool isFinal = ReadFlag(frame);
            if (!IsValidScore(score, combo, accuracy)) throw new InvalidDataException("상대 점수의 범위가 잘못되었습니다.");
            lock (gate)
            {
                if (state != PeerState.Scheduled || remoteScore.Final) return;
                remoteScore = new ScoreUpdate { Score = score, Combo = combo, Accuracy = accuracy, Final = isFinal };
                snapshot = null;
            }
        }

        private static bool ReadFlag(BinaryReader frame)
        {
            byte value = frame.ReadByte();
            if (value > 1) throw new InvalidDataException("P2P 메시지의 형식이 잘못되었습니다.");
            return value == 1;
        }

        private static double ReadTime(BinaryReader frame)
        {
            double time = frame.ReadDouble();
            if (!PeerClock.IsFinite(time) || time < 0 || time > 1e12)
                throw new InvalidDataException("P2P 시작 시각의 형식이 잘못되었습니다.");
            return time;
        }

        private static void SendTime(PeerChannel channel, FrameKind kind, double time)
        {
            channel.Begin(kind).Write(time);
            channel.Send();
        }

        private void Close(string failure)
        {
            lock (gate)
            {
                if (state == PeerState.Closed) return;
                disposed = true;
                state = PeerState.Closed;
                error = failure;
                snapshot = null;
                if (listener != null) listener.Stop();
                listener = null;
                if (connection != null) connection.Close();
                connection = null;
            }
        }

        public void Dispose()
        {
            Close(null);
        }
    }
}
