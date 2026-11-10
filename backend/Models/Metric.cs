namespace backend.Models;

public class Metric
{
    public int Id { get; set; }

    public int N_Attempts { get; set; }
    public int N_Accepted { get; set; }
    public int N_WrongAnswer { get; set; }
    public int N_TimeLimit { get; set; }
    public int N_MemoryLimit { get; set; }
    public int N_RuntimeError { get; set; }
    public int N_CompilationError { get; set; }
    public int N_IdlenessLimitExceeded { get; set; }
    public int N_SecurityViolation { get; set; }

    public void Record(Verdict verdict)
    {
        switch (verdict)
        {
            case Verdict.Accepted: N_Accepted++; break;
            case Verdict.WrongAnswer: N_WrongAnswer++; break;
            case Verdict.TimeLimit: N_TimeLimit++; break;
            case Verdict.MemoryLimit: N_MemoryLimit++; break;
            case Verdict.RuntimeError: N_RuntimeError++; break;
            case Verdict.CompilationError: N_CompilationError++; break;
            case Verdict.IdlenessLimitExceeded: N_IdlenessLimitExceeded++; break;
            case Verdict.SecurityViolation: N_SecurityViolation++; break;
            default: throw new ArgumentOutOfRangeException(nameof(verdict), verdict, "Undefined verdict.");
        }

        N_Attempts++;
    }
}
