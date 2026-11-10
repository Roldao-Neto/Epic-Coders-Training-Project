using backend.Models;

namespace backend.Contracts;

public sealed record MetricResponse(
    int Attempts,
    int Accepted,
    int WrongAnswer,
    int TimeLimit,
    int MemoryLimit,
    int RuntimeError,
    int CompilationError,
    int IdlenessLimitExceeded,
    int SecurityViolation)
{
    public static MetricResponse From(Metric metric) => new(
        metric.N_Attempts,
        metric.N_Accepted,
        metric.N_WrongAnswer,
        metric.N_TimeLimit,
        metric.N_MemoryLimit,
        metric.N_RuntimeError,
        metric.N_CompilationError,
        metric.N_IdlenessLimitExceeded,
        metric.N_SecurityViolation);
}
