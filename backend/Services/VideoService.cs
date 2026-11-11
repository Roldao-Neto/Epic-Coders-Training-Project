using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class VideoService(AppDbContext db)
{
    public async Task<Video> CreateAsync(int callerId, VideoCreateRequest request, CancellationToken cancellationToken = default)
    {
        var author = await db.Accounts.SingleOrDefaultAsync(account => account.Id == callerId && account.DeletedWhen == null, cancellationToken)
            ?? throw new ForbiddenException("Only active accounts can upload videos.");
        if (author is User { VideoBannedWhen: not null })
            throw new ForbiddenException("You are banned from posting videos.");

        var roadmap = await db.Roadmaps.SingleOrDefaultAsync(roadmap => roadmap.Id == request.RoadmapId && roadmap.DeletedWhen == null, cancellationToken)
            ?? throw new NotFoundException("Roadmap not found.");

        var video = new Video { Url = string.Empty, Title = string.Empty, Likes = [], Dislikes = [] };
        Apply(video, request.ToVideoRequest());
        video.Author = author;
        video.Roadmap = roadmap;
        video.Status = author is Admin ? VideoStatus.Approved : VideoStatus.Pending;
        var lastPosition = await db.Videos
            .Where(existing => existing.DeletedWhen == null && existing.Roadmap!.Id == roadmap.Id)
            .MaxAsync(existing => (int?)existing.Position, cancellationToken);
        video.Position = lastPosition + 1 ?? 0;

        db.Videos.Add(video);
        await db.SaveChangesAsync(cancellationToken);
        return video;
    }

    public async Task<List<Video>> ListAsync(Viewer viewer, CancellationToken cancellationToken = default) =>
        await ActiveVideos().Where(VideoVisibility.VisibleTo(viewer)).OrderBy(video => video.Id).ToListAsync(cancellationToken);

    public async Task<Video> GetAsync(Viewer viewer, int videoId, CancellationToken cancellationToken = default) =>
        await ActiveVideos().Where(VideoVisibility.VisibleTo(viewer)).SingleOrDefaultAsync(video => video.Id == videoId, cancellationToken)
        ?? throw new NotFoundException("Video not found.");

    public async Task<Video> UpdateAsync(Viewer viewer, int videoId, VideoRequest request, CancellationToken cancellationToken = default)
    {
        var video = await GetAsync(viewer, videoId, cancellationToken);
        EnsureCanModify(viewer, video);

        Apply(video, request);
        if (!viewer.IsAdmin)
        {
            video.Status = VideoStatus.Pending;
            video.RejectionReason = null;
        }
        await db.SaveChangesAsync(cancellationToken);
        return video;
    }

    public async Task DeleteAsync(Viewer viewer, int videoId, CancellationToken cancellationToken = default)
    {
        var video = await GetAsync(viewer, videoId, cancellationToken);
        EnsureCanModify(viewer, video);

        video.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<List<Video>> ListPendingAsync(CancellationToken cancellationToken = default) =>
        await ActiveVideos().Where(video => video.Status == VideoStatus.Pending).OrderBy(video => video.Id).ToListAsync(cancellationToken);

    public async Task<Video> ApproveAsync(int videoId, CancellationToken cancellationToken = default) =>
        await ChangeStatusAsync(videoId, VideoStatus.Approved, rejectionReason: null, cancellationToken);

    public async Task<Video> RejectAsync(int videoId, VideoRejectRequest request, CancellationToken cancellationToken = default)
    {
        var reason = request.Reason?.Trim();
        if (string.IsNullOrEmpty(reason))
            throw new InvalidInputException("The rejection reason cannot be blank.");
        if (reason.Length > VideoRejectRequest.ReasonMaxLength)
            throw new InvalidInputException($"The rejection reason cannot exceed {VideoRejectRequest.ReasonMaxLength} characters.");

        return await ChangeStatusAsync(videoId, VideoStatus.Rejected, reason, cancellationToken);
    }

    public async Task<Video> PlaceAsync(int videoId, VideoPlacementRequest request, CancellationToken cancellationToken = default)
    {
        var video = await ActiveVideos().SingleOrDefaultAsync(video => video.Id == videoId, cancellationToken)
            ?? throw new NotFoundException("Video not found.");
        var roadmap = await db.Roadmaps.SingleOrDefaultAsync(roadmap => roadmap.Id == request.RoadmapId && roadmap.DeletedWhen == null, cancellationToken)
            ?? throw new NotFoundException("Roadmap not found.");

        video.Roadmap = roadmap;
        video.Position = request.Position;
        await db.SaveChangesAsync(cancellationToken);
        return video;
    }

    private async Task<Video> ChangeStatusAsync(int videoId, VideoStatus status, string? rejectionReason, CancellationToken cancellationToken)
    {
        var video = await ActiveVideos().SingleOrDefaultAsync(video => video.Id == videoId, cancellationToken)
            ?? throw new NotFoundException("Video not found.");
        if (video.Status == status)
            throw new ConflictException($"The video is already {status}.");

        video.Status = status;
        video.RejectionReason = rejectionReason;
        await db.SaveChangesAsync(cancellationToken);
        return video;
    }

    private static void EnsureCanModify(Viewer viewer, Video video)
    {
        var isAuthor = viewer.AccountId is not null && video.Author?.Id == viewer.AccountId;
        if (!viewer.IsAdmin && !isAuthor)
            throw new ForbiddenException("Only the author or an admin can modify this video.");
    }

    public async Task<List<Question>> ListQuestionsAsync(Viewer viewer, int videoId, CancellationToken cancellationToken = default)
    {
        await GetAsync(viewer, videoId, cancellationToken);

        return await db.Questions
            .Include(question => question.Author)
            .Include(question => question.VideoSolution)
            .Include(question => question.Likes)
            .Include(question => question.Dislikes)
            .Where(question => question.DeletedWhen == null && question.VideoSolution!.Id == videoId)
            .AsSplitQuery()
            .OrderBy(question => question.Id)
            .ToListAsync(cancellationToken);
    }

    public Task<ReactionResponse> LikeAsync(Viewer viewer, int videoId, CancellationToken cancellationToken = default) =>
        ReactAsync(viewer, videoId, video => (video.Likes, video.Dislikes), cancellationToken);

    public Task<ReactionResponse> DislikeAsync(Viewer viewer, int videoId, CancellationToken cancellationToken = default) =>
        ReactAsync(viewer, videoId, video => (video.Dislikes, video.Likes), cancellationToken);

    private async Task<ReactionResponse> ReactAsync(
        Viewer viewer,
        int videoId,
        Func<Video, (List<User> Chosen, List<User> Opposite)> select,
        CancellationToken cancellationToken)
    {
        var callerId = viewer.AccountId ?? 0;
        var caller = await db.Users.SingleOrDefaultAsync(user => user.Id == callerId, cancellationToken)
            ?? throw new ForbiddenException("Only users can react to videos.");
        var video = await GetAsync(viewer, videoId, cancellationToken);

        var (chosen, opposite) = select(video);
        Reactions.Toggle(chosen, opposite, caller);
        await db.SaveChangesAsync(cancellationToken);
        return Reactions.StateFor(video.Likes, video.Dislikes, callerId);
    }

    private IQueryable<Video> ActiveVideos() =>
        db.Videos
            .Include(video => video.Author)
            .Include(video => video.Roadmap)
            .Include(video => video.Likes)
            .Include(video => video.Dislikes)
            .Where(video => video.DeletedWhen == null)
            .AsSplitQuery();

    private static void Apply(Video video, VideoRequest request)
    {
        var title = request.Title?.Trim();
        if (string.IsNullOrEmpty(title))
            throw new InvalidInputException("The video title cannot be blank.");

        var url = request.Url?.Trim();
        if (string.IsNullOrEmpty(url)
            || !Uri.TryCreate(url, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            throw new InvalidInputException("The video URL must be an absolute http or https URL.");

        if (request.DurationSeconds is < 0 or > VideoRequest.DurationMaxSeconds)
            throw new InvalidInputException("The video duration must be between 0 and 86400 seconds.");

        video.Title = title;
        video.Url = url;
        video.Duration = TimeSpan.FromSeconds(request.DurationSeconds);
    }
}
