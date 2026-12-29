using System;
using System.Threading;
using MuWorld.Network;

namespace MuWorld.Tests
{
    public static class PeerTests
    {
        private const string Content = "test-track-verified-id";

        public static int Main()
        {
            try
            {
                ClockFiltersQueueDelay();
                DirectMatchAndReconnect();
                MismatchedNotesCannotStart();
                CancelListening();
                Console.WriteLine("4 peer tests passed (clock, scheduled start/scores/reconnect, compatibility, cancellation).");
                return 0;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(error);
                return 1;
            }
        }

        private static void ClockFiltersQueueDelay()
        {
            var clock = new PeerClock();
            for (int index = 0; index < 6; index++)
            {
                double sent = 100 + index;
                double transit = index == 2 ? 0.150 : 0.006;
                clock.Add(sent, sent + 30 + transit, sent + 30 + transit + 0.003,
                    sent + transit + 0.003 + 0.006);
            }
            double offset, delay, uncertainty;
            Require(clock.Estimate(105.5, out offset, out delay, out uncertainty), "Fast samples should synchronize.");
            Require(Math.Abs(offset - 30) < 0.00001, "Remote clock assumed wrong offset.");
            Require(Math.Abs(delay - 0.012) < 0.00001, "Remote processing time must be excluded from RTT.");
            Require(Math.Abs(uncertainty - 0.006) < 0.00001, "Uncertainty should include half transit time.");
            Require(!clock.Estimate(200, out offset, out delay, out uncertainty), "Expired samples must not start a match.");

            var slow = new PeerClock();
            for (int index = 0; index < 6; index++)
            {
                double sent = 100 + index;
                slow.Add(sent, sent + 0.1, sent + 0.1, sent + 0.2);
            }
            Require(!slow.Estimate(106, out offset, out delay, out uncertainty), "High uncertainty should block start.");
        }

        private static void DirectMatchAndReconnect()
        {
            int previousPort;
            using (PeerMatch host = PeerMatch.Host(0, 4, Content))
            using (PeerMatch guest = PeerMatch.Join("127.0.0.1", host.Snapshot.Port, 4, Content))
            {
                previousPort = host.Snapshot.Port;
                WaitUntil(() => host.Snapshot.State == PeerState.Lobby && guest.Snapshot.State == PeerState.Lobby, 5,
                    "Both peers synchronize before opening the lobby.");
                Require(!host.TryStart(), "A match starts only when both peers are ready.");
                host.SetReady(true);
                guest.SetReady(true);
                WaitUntil(() => host.Snapshot.RemoteReady && guest.Snapshot.RemoteReady, 2, "Both peers report readiness.");
                Require(!guest.TryStart(), "Only the host may schedule a match.");
                Require(host.TryStart(), "Host should schedule start.");
                Require(!host.TryStart(), "Repeated start request should be ignored.");
                WaitUntil(() => host.Snapshot.LocalStartTime.HasValue && guest.Snapshot.LocalStartTime.HasValue, 2,
                    "Both peers agree on start before local playback.");
                double hostStart = host.Snapshot.LocalStartTime.Value;
                double guestStart = guest.Snapshot.LocalStartTime.Value;
                Require(Math.Abs(hostStart - guestStart) < 0.020, "Loopback start clocks should agree within 20 ms.");
                Console.WriteLine("Loopback host RTT {0:F3} ms; estimated start difference {1:F3} ms.",
                    host.Snapshot.RoundTripMs, Math.Abs(hostStart - guestStart) * 1000);
                Require(Math.Min(hostStart, guestStart) - PeerMatch.ClockSeconds > 0.4, "Audio needs time to prepare.");
                WaitUntil(() => PeerMatch.ClockSeconds > Math.Max(hostStart, guestStart), 4, "Scheduled time elapsed.");

                host.SendScore(510000, 24, 88.0, false);
                WaitUntil(() => guest.Snapshot.RemoteScore == 510000, 2, "In-game score reaches the other peer.");
                host.SendScore(880000, 50, 96.5, true);
                guest.SendScore(990000, 42, 99.0, true);
                WaitUntil(() => host.Snapshot.RemoteFinished && guest.Snapshot.RemoteFinished, 2, "Final score reaches both peers.");
                Require(host.Snapshot.RemoteScore == 990000 && host.Snapshot.RemoteCombo == 42
                    && host.Snapshot.RemoteAccuracy == 99.0, "Host sees the guest's final score.");
                Require(guest.Snapshot.RemoteScore == 880000 && guest.Snapshot.RemoteCombo == 50
                    && guest.Snapshot.RemoteAccuracy == 96.5, "Guest sees the host's final score.");
                host.SendScore(1, 1, 1, false);
                Require(guest.Snapshot.RemoteFinished && guest.Snapshot.RemoteScore == 880000,
                    "Live score cannot replace the final result.");
                host.Dispose();
                WaitUntil(() => guest.Snapshot.State == PeerState.Closed, 2, "Connected peer observes disconnect.");
            }

            using (PeerMatch reopened = PeerMatch.Host(previousPort, 6, Content))
            using (PeerMatch retried = PeerMatch.Join("localhost", reopened.Snapshot.Port, 6, Content))
            {
                WaitUntil(() => reopened.Snapshot.State == PeerState.Lobby && retried.Snapshot.State == PeerState.Lobby, 4,
                    "A new connection can be made after a round ends.");
            }
        }

        private static void MismatchedNotesCannotStart()
        {
            using (PeerMatch host = PeerMatch.Host(0, 4, Content))
            using (PeerMatch guest = PeerMatch.Join("localhost", host.Snapshot.Port, 4, Content + "-changed"))
            {
                WaitUntil(() => host.Snapshot.State == PeerState.Closed && guest.Snapshot.State == PeerState.Closed, 3,
                    "Both peers reject unequal chart and audio contents.");
                Require(!string.IsNullOrEmpty(host.Snapshot.Error) && !host.TryStart(), "Incompatible rounds stay closed.");
            }
        }

        private static void CancelListening()
        {
            int port;
            using (PeerMatch host = PeerMatch.Host(0, 4, Content))
            {
                port = host.Snapshot.Port;
                host.Dispose();
                Require(host.Snapshot.State == PeerState.Closed, "Canceled host closes immediately.");
            }
            using (PeerMatch reopened = PeerMatch.Host(port, 4, Content))
                Require(reopened.Snapshot.Port == port, "The canceled listener releases its port.");
        }

        private static void WaitUntil(Func<bool> condition, double seconds, string message)
        {
            double deadline = PeerMatch.ClockSeconds + seconds;
            while (!condition() && PeerMatch.ClockSeconds < deadline) Thread.Sleep(10);
            Require(condition(), message);
        }

        private static void Require(bool condition, string message)
        {
            if (!condition) throw new InvalidOperationException(message);
        }
    }
}
