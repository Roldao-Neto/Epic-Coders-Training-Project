using System.Linq.Expressions;

using backend.Authorization;
using backend.Models;

namespace backend.Services;

public static class VideoVisibility
{
    public static Expression<Func<Video, bool>> VisibleTo(Viewer viewer)
    {
        var accountId = viewer.AccountId;
        var isAdmin = viewer.IsAdmin;
        return video => video.DeletedWhen == null
            && (video.Status == VideoStatus.Approved
                || isAdmin
                || (video.Author != null && video.Author.Id == accountId));
    }

    public static Func<Video, bool> VisiblePredicate(Viewer viewer) => VisibleTo(viewer).Compile();
}
