using System;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Windows.Input;
using System.Xml;
using System.Xml.Linq;
using MuWorld.Rhythm;

namespace MuWorld
{
    internal sealed class Preferences
    {
        private static readonly string Folder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MuWorld");
        private static readonly string FileName = Path.Combine(Folder, "settings.xml");
        private readonly Record[] records = new Record[2];
        private readonly Record[] legacyRecords = new Record[2];
        internal readonly Key[] FourKeys = { Key.D, Key.F, Key.J, Key.K };
        internal readonly Key[] SixKeys = { Key.S, Key.D, Key.F, Key.J, Key.K, Key.L };
        internal int Lanes = 4;
        internal int Speed = 10;
        internal int Volume = 80;
        internal int InputOffset;
        internal int VisualOffset;
        internal bool ReduceEffects;

        internal Key[] Keys(int lanes) { return lanes == 4 ? FourKeys : SixKeys; }
        internal Record Best(int lanes) { return records[lanes == 4 ? 0 : 1]; }
        internal Record LegacyBest(int lanes) { return legacyRecords[lanes == 4 ? 0 : 1]; }

        internal bool UpdateBest(int lanes, int score, int combo, double accuracy)
        {
            var best = Best(lanes);
            if (best != null && (best.Score > score || (best.Score == score && best.Combo >= combo)))
                return false;
            records[lanes == 4 ? 0 : 1] = new Record(score, combo, accuracy);
            return true;
        }

        internal static Preferences Load()
        {
            var settings = new Preferences();
            try
            {
                var file = new FileInfo(FileName);
                if (!file.Exists || file.Length > 8192) return settings;
                XElement root;
                using (var reader = XmlReader.Create(FileName, new XmlReaderSettings
                    { DtdProcessing = DtdProcessing.Prohibit, MaxCharactersInDocument = 8192 }))
                    root = XElement.Load(reader);
                settings.Lanes = Integer(root, "lanes", 4, 4, 6) == 6 ? 6 : 4;
                settings.Speed = Integer(root, "speed", 10, 7, 22);
                settings.Volume = Integer(root, "volume", 80, 0, 100);
                settings.InputOffset = Integer(root, "inputOffset", 0, -200, 200);
                settings.VisualOffset = Integer(root, "visualOffset", 0, -200, 200);
                settings.ReduceEffects = Integer(root, "reduceEffects", 0, 0, 1) == 1;
                foreach (int mode in new[] { 4, 6 })
                {
                    var keys = settings.Keys(mode);
                    string keysValue = (string)root.Attribute("keys" + mode);
                    if (keysValue != null)
                    {
                        var candidate = keysValue.Split(',').Select(ParseKey).ToArray();
                        if (candidate.Length == keys.Length && candidate.All(IsLaneKey)
                            && candidate.Distinct().Count() == keys.Length)
                            Array.Copy(candidate, keys, keys.Length);
                    }
                    int slot = mode == 4 ? 0 : 1;
                    settings.legacyRecords[slot] = ReadRecord(root.Element("record" + mode));
                    settings.records[slot] = ReadRecord(root.Element(CurrentRecordName(mode)));
                }
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            catch (XmlException) { }
            return settings;
        }

        internal bool Save()
        {
            var root = new XElement("muworld", new XAttribute("lanes", Lanes),
                new XAttribute("speed", Speed), new XAttribute("volume", Volume),
                new XAttribute("inputOffset", InputOffset), new XAttribute("visualOffset", VisualOffset),
                new XAttribute("reduceEffects", ReduceEffects ? 1 : 0),
                new XAttribute("keys4", string.Join(",", FourKeys.Select(key => key.ToString()))),
                new XAttribute("keys6", string.Join(",", SixKeys.Select(key => key.ToString()))));
            foreach (int mode in new[] { 4, 6 })
            {
                AppendRecord(root, "record" + mode, LegacyBest(mode));
                AppendRecord(root, CurrentRecordName(mode), Best(mode));
            }
            string temporary = null;
            try
            {
                Directory.CreateDirectory(Folder);
                temporary = Path.Combine(Folder, Guid.NewGuid() + ".tmp");
                root.Save(temporary);
                if (File.Exists(FileName)) File.Replace(temporary, FileName, null);
                else File.Move(temporary, FileName);
                return true;
            }
            catch (IOException) { return false; }
            catch (UnauthorizedAccessException) { return false; }
            finally
            {
                if (temporary != null)
                {
                    try { File.Delete(temporary); }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
            }
        }

        private static string CurrentRecordName(int lanes) { return "record-" + Chart.Revision + "-" + lanes; }

        private static Record ReadRecord(XElement element)
        {
            double accuracy;
            if (element == null || !double.TryParse((string)element.Attribute("accuracy"), NumberStyles.Float,
                CultureInfo.InvariantCulture, out accuracy) || !(accuracy >= 0 && accuracy <= 100))
                return null;
            return new Record(Integer(element, "score", 0, 0, 1000000), Integer(element, "combo", 0, 0, 10000), accuracy);
        }

        private static void AppendRecord(XElement root, string name, Record record)
        {
            if (record == null) return;
            root.Add(new XElement(name, new XAttribute("score", record.Score), new XAttribute("combo", record.Combo),
                new XAttribute("accuracy", record.Accuracy)));
        }

        private static int Integer(XElement element, string name, int fallback, int min, int max)
        {
            int value;
            return int.TryParse((string)element.Attribute(name), out value) && value >= min && value <= max
                ? value : fallback;
        }

        private static Key ParseKey(string name)
        {
            Key value;
            return Enum.TryParse(name, out value) ? value : Key.None;
        }

        internal static bool IsLaneKey(Key key)
        {
            return (key >= Key.A && key <= Key.Z) || (key >= Key.D0 && key <= Key.D9)
                || (key >= Key.NumPad0 && key <= Key.NumPad9) || key == Key.OemComma
                || key == Key.OemPeriod || key == Key.OemSemicolon;
        }

        internal sealed class Record
        {
            internal readonly int Score;
            internal readonly int Combo;
            internal readonly double Accuracy;

            internal Record(int score, int combo, double accuracy)
            {
                Score = score;
                Combo = combo;
                Accuracy = accuracy;
            }
        }
    }
}
