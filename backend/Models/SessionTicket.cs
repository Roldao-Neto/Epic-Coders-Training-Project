namespace backend.Models;

public class SessionTicket
{
    public string Key { get; set; } = string.Empty;

    public byte[] Value { get; set; } = [];

    public DateTime IssuedUtc { get; set; }

    public DateTime ExpiresUtc { get; set; }
}
