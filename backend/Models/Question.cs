namespace backend.Models;

public class Question
{
    public int Id { get; set; }
    
    public required string Title { get; set; }
    public required bool IsExternal { get; set; }
    public required string QuestionPath { get; set; }
    public string? SolutionPath { get; set; }
    
    public DateTime? DeletedWhen { get; set; }

    public Account? Author { get; set; }
    public Video? VideoSolution { get; set; }
    
    public required Metric Metric { get; set; }
    
    public required List<User> Likes { get; set; } = [];
    public required List<User> Dislikes { get; set; } = [];
}
