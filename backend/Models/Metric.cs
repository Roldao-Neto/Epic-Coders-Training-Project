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
}
