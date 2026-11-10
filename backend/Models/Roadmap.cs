namespace backend.Models;

public class Roadmap
{
    public int Id { get; set; }

    public required string Title { get; set; }
    public required bool IsOpenAccess { get; set; }

    public int Position { get; set; }

    public DateTime? DeletedWhen { get; set; }

    public Roadmap? Father { get; set; }
    public List<Roadmap> Roadmaps { get; set; } = [];
    public required List<Video> Videos { get; set; } = [];
}
