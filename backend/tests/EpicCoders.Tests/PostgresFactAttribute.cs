namespace EpicCoders.Tests;

public sealed class PostgresFactAttribute : FactAttribute
{
    public const string ConnectionStringVariable = "EPIC_CODERS_TEST_POSTGRES";

    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(ConnectionStringVariable)))
        {
            Skip = $"Set {ConnectionStringVariable} to run";
        }
    }
}
