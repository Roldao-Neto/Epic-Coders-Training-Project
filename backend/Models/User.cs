namespace backend.Models;

public class User : Account
{
    public required Metric Metrics { get; set; }

    public DateTime? VideoBannedWhen { get; set; }
    
    public Team? Team { get; set; }
    
    public List<StudyGroup> StudyGroups { get; set; } = [];

    public List<Question> QuestionLikes { get; set; } = [];
    public List<Question> QuestionDislikes { get; set; } = [];
    public List<Question> QuestionSolved { get; set; } = [];
    public List<QuestionTried> QuestionTried { get; set; } = [];

    public List<Video> VideoLikes { get; set; } = [];
    public List<Video> VideoDislikes { get; set; } = [];
}
