using backend.Services;

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace backend.Controllers;

public class DomainExceptionFilter : IExceptionFilter
{
    public void OnException(ExceptionContext context)
    {
        if (context.Exception is not DomainException exception)
            return;

        var status = exception switch
        {
            NotFoundException => StatusCodes.Status404NotFound,
            ForbiddenException => StatusCodes.Status403Forbidden,
            InvalidInputException => StatusCodes.Status400BadRequest,
            _ => StatusCodes.Status409Conflict
        };

        context.Result = new ObjectResult(new ProblemDetails { Status = status, Detail = exception.Message })
        {
            StatusCode = status
        };
        context.ExceptionHandled = true;
    }
}
