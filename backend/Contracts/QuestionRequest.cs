using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record QuestionRequest(
    [Required] string Title,
    bool IsExternal,
    [Required] string QuestionPath,
    string? SolutionPath);
