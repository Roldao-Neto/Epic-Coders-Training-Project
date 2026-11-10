using backend.Models;

namespace EpicCoders.Tests.Services;

public class MetricTests
{
    [Fact]
    public void Record_WithUndefinedVerdict_ThrowsAndLeavesCountersUntouched()
    {
        var metric = new Metric();

        Assert.Throws<ArgumentOutOfRangeException>(() => metric.Record((Verdict)99));
        Assert.Equal(0, metric.N_Attempts);
    }

    [Fact]
    public void Record_CountsAttemptAndVerdict()
    {
        var metric = new Metric();

        metric.Record(Verdict.WrongAnswer);

        Assert.Equal(1, metric.N_Attempts);
        Assert.Equal(1, metric.N_WrongAnswer);
    }
}
