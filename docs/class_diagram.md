# Class Diagram

All private attributes have gets and sets, not shown in the repo.

```mermaid
classDiagram

%% Classes

    class Account{
        <<abstract>>
        %% attributes
        -username: String
        -email: String
        %% -password: String -> MVP GitHub only
        -creation_date: Date
        -last_login: Date

        -deleted_when: Date

        %% methods
    }

    class User{
        %% attributes
        -video_banned_when: Date

        %% methods
    }

    class Admin{
        %% attributes
        
        %% methods
    }

    class Metric{
        %% attributes
        -n_attempts: int
        -n_accepted: int
        -n_wrong_answer: int
        -n_time_limit: int
        -n_memory_limit: int
        -n_runtime_error: int
        -n_compilation_error: int
        -n_idleness_limit_exceeded: int
        -n_security_violation: int

        %% methods 
    }

    class Team{
        %% attributes
        -name: String
        
        -creation_date: Date
        -deleted_when: Date

        %% methods
    }

    class Study_group{
        %% attributes
        -name: String

        -deleted_when: Date

        %% methods
    }

    class Question{
      %% attributes
      -title: String
      -is_external: Boolean
      -question_path: String
      -solution_path: String

      -deleted_when: Date

      %% methods
    }

    class Question_tried{
      %% attributes
      -last_verdict: Verdict

      %% methods
    }

    class Video{
      %% attributes
      -url: String
      -title: String
      -duration: <int, int>
      -status: Pending | Approved | Rejected
      -rejection_reason: String
      -position: int

      -deleted_when: Date
      
      %% methods
    }

    class Roadmap{
      %% attributes
      -title: String
      -is_open_access: Boolean
      -position: int

      -deleted_when: Date

      %% methods
    }

    class Comment{
      %% attributes
      -text: String
      -date: Date

      -deleted_when: Date

      %% methods
    }

%% Relationships

    Account <|-- User
    Account <|-- Admin

    Metric "1" --* "1" User : metrics
    Metric "1" --* "1" Team : metrics
    Metric "1" --* "1" Question : metrics

    Team "*" --> "1" User : creator
    Team "*" --> "1" User : manager
    Team "0..1" <--> "1..3" User : members

    Study_group "*" --> "1" User : creator
    Study_group "*" --> "1" User : manager
    Study_group "*" <--> "*" User : members

    User "*" <--> "*" Question : likes
    User "*" <--> "*" Question : dislikes
    User "1" --> "*" Question : solved
    User "1" --> "*" Question_tried : tried
    Question_tried "*" --> "1" Question : question

    Roadmap "0..1" <--> "*" Roadmap : roadmaps
    Roadmap "1" --> "*" Video : videos

    Video "0..1" --> "*" Question : questions
    Question "1" --> "0..1" Video : video_solution
    
    Video "1" --> "*" Comment : comments
    User "*" <--> "*" Video : likes
    User "*" <--> "*" Video : dislikes

    Comment "0..1" --> "*" Comment : comments
    Comment "*" --> "1" Account : author
    Question "*" --> "0..1" Account : author
    Video "*" --> "0..1" Account : author

```