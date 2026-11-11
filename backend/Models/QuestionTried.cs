namespace backend.Models;

public class QuestionTried
{
    public required User User { get; set; }
    public required Question Question { get; set; }
    public Verdict? LastVerdict { get; set; }
}
