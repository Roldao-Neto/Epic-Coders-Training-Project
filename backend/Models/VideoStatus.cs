using System.Text.Json.Serialization;

namespace backend.Models;

[JsonConverter(typeof(VideoStatusJsonConverter))]
public enum VideoStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2
}

public sealed class VideoStatusJsonConverter() : JsonStringEnumConverter<VideoStatus>(allowIntegerValues: false);
