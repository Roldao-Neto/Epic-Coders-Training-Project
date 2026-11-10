using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record QuestionVideoRequest([Range(1, int.MaxValue)] int? VideoId);
