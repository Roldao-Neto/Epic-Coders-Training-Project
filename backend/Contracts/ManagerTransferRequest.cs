using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record ManagerTransferRequest([Range(1, int.MaxValue)] int UserId);
