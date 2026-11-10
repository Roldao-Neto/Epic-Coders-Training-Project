using System.Text.Json.Serialization;

namespace backend.Models;

[JsonConverter(typeof(VerdictJsonConverter))]
public enum Verdict
{
    Accepted,
    WrongAnswer,
    TimeLimit,
    MemoryLimit,
    RuntimeError,
    CompilationError,
    IdlenessLimitExceeded,
    SecurityViolation
}

public sealed class VerdictJsonConverter() : JsonStringEnumConverter<Verdict>(allowIntegerValues: false);
