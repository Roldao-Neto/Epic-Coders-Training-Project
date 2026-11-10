using System.ComponentModel.DataAnnotations;

using backend.Models;

namespace backend.Contracts;

public sealed record AttemptRequest([Required, EnumDataType(typeof(Verdict))] Verdict? Verdict);
