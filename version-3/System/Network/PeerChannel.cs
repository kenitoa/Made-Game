using System;
using System.IO;
using System.Net.Sockets;

namespace MuWorld.Network
{
    internal enum FrameKind : byte
    {
        Hello = 1, Ping, Pong, Ready, StartOffer, StartReceipt, StartCommit, StartDecline, Score
    }

    internal sealed class PeerChannel : IDisposable
    {
        private const int FrameBytes = 68;
        private readonly Socket socket;
        private readonly NetworkStream stream;
        private readonly byte[] incoming = new byte[FrameBytes];
        private readonly byte[] outgoing = new byte[FrameBytes];
        private readonly MemoryStream inputBuffer;
        private readonly MemoryStream outputBuffer;
        private readonly BinaryReader reader;
        private readonly BinaryWriter writer;
        private int receivedBytes;

        internal PeerChannel(TcpClient client)
        {
            socket = client.Client;
            if (socket == null) throw new ObjectDisposedException("TcpClient");
            socket.NoDelay = true;
            stream = new NetworkStream(socket, false);
            stream.ReadTimeout = 1000;
            stream.WriteTimeout = 1000;
            inputBuffer = new MemoryStream(incoming, false);
            outputBuffer = new MemoryStream(outgoing, true);
            reader = new BinaryReader(inputBuffer);
            writer = new BinaryWriter(outputBuffer);
        }

        internal BinaryReader Receive()
        {
            // TCP supplies an ordered stream. Keep a partial fixed-size frame until all bytes arrive.
            if (!socket.Poll(10000, SelectMode.SelectRead)) return null;
            int count = stream.Read(incoming, receivedBytes, FrameBytes - receivedBytes);
            if (count == 0) throw new EndOfStreamException();
            receivedBytes += count;
            if (receivedBytes != FrameBytes) return null;
            receivedBytes = 0;
            inputBuffer.Position = 0;
            return reader;
        }

        internal BinaryWriter Begin(FrameKind kind)
        {
            Array.Clear(outgoing, 0, outgoing.Length);
            outputBuffer.Position = 0;
            writer.Write((byte)kind);
            return writer;
        }

        internal void Send()
        {
            stream.Write(outgoing, 0, outgoing.Length);
        }

        public void Dispose()
        {
            reader.Dispose();
            writer.Dispose();
            stream.Dispose();
        }
    }
}
