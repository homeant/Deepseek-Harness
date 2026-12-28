// The desktop sends a single 16 kHz mono PCM16 utterance on stdin.
// Only use installed dictation models. Never request a microphone or assets.
import AVFoundation
import Foundation
import Speech

@main
struct AppleDictation {
    static func main() async {
        let englishWake = CommandLine.arguments.contains("--english-wake")
        let language = Locale(identifier: englishWake ? "en_US" : "zh_CN")
        guard let locale = await DictationTranscriber.supportedLocale(equivalentTo: language),
              await DictationTranscriber.installedLocales.contains(locale) else {
            if englishWake { return }
            exit(2)
        }
        if CommandLine.arguments.contains("--check") { return }
        do {
            let input = FileHandle.standardInput.readDataToEndOfFile()
            guard let newline = input.firstIndex(of: 10), newline <= 16384 else { exit(3) }
            let hints = try JSONDecoder().decode([String].self, from: input.prefix(upTo: newline))
            let data = input.suffix(from: newline + 1)
            let frames = AVAudioFrameCount(data.count / 2)
            guard frames > 0, frames <= 320000, data.count.isMultiple(of: 2),
                  let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: false),
                  let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames),
                  let channel = buffer.int16ChannelData?[0] else { exit(3) }
            buffer.frameLength = frames
            data.copyBytes(to: UnsafeMutableRawBufferPointer(start: channel, count: data.count))

            let wakeWord = CommandLine.arguments.contains("--wake") ? hints.first : nil
            var preset = DictationTranscriber.Preset.shortDictation
            if wakeWord != nil { preset.reportingOptions.insert(.alternativeTranscriptions) }
            let module = DictationTranscriber(locale: locale, preset: preset)
            let analyzer = SpeechAnalyzer(modules: [module])
            if !hints.isEmpty {
                let context = AnalysisContext()
                context.contextualStrings[.general] = hints
                try await analyzer.setContext(context)
            }
            let transcript = Task {
                var text = ""
                let trim = CharacterSet.punctuationCharacters.union(.whitespacesAndNewlines)
                for try await result in module.results {
                    let best = String(result.text.characters)
                    // Prefer an exact name among the first alternatives only for
                    // a standalone segment. Never replace a question with a name.
                    if let wakeWord, best.trimmingCharacters(in: trim).count == wakeWord.count,
                       result.alternatives.prefix(3).contains(where: {
                           String($0.characters).trimmingCharacters(in: trim).caseInsensitiveCompare(wakeWord) == .orderedSame
                       }) {
                        text += wakeWord + " "
                    } else {
                        text += best
                    }
                }
                return text
            }
            let (stream, continuation) = AsyncStream<AnalyzerInput>.makeStream()
            continuation.yield(AnalyzerInput(buffer: buffer))
            continuation.finish()
            if let end = try await analyzer.analyzeSequence(stream) {
                try await analyzer.finalizeAndFinish(through: end)
                print(try await transcript.value)
            } else {
                await analyzer.cancelAndFinishNow()
            }
        } catch { exit(4) }
    }
}
